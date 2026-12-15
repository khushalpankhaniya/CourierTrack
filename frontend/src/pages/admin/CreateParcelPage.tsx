import { lazy, Suspense, useRef, useState, type FocusEvent, type FormEvent, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Card, CardContent, TextField } from "@mui/material";
import {
  createParcel,
  formatRupees,
  geocodeAddress,
  getParcelCreateFieldErrors,
  getParcelErrorMessage,
  isParcelCreateField,
  parcelCreateFieldNames,
  type ParcelCreateField,
  type ParcelCreateInput,
} from "../../api/parcels";
import { OutlinedButton, PrimaryButton } from "../../components/common/buttons";
import { AppIcon, type AppIconName } from "../../components/common/icons";
import { useToast } from "../../components/common/feedback";
import { AdminShell } from "./AdminShell";

const LocationPickerMap = lazy(() =>
  import("../../components/map").then((module) => ({ default: module.LocationPickerMap })),
);

type MapPosition = [number, number];

interface ParcelFormValues {
  sender_name: string;
  sender_phone: string;
  receiver_name: string;
  receiver_phone: string;
  address: string;
  weight_kg: string;
}

const initialValues: ParcelFormValues = {
  sender_name: "",
  sender_phone: "",
  receiver_name: "",
  receiver_phone: "",
  address: "",
  weight_kg: "1",
};

function validateParcelField(field: ParcelCreateField, value: string): string | undefined {
  switch (field) {
    case "sender_name":
      if (!value.trim()) return "Sender name is required.";
      if (value.length > 100) return "Name must be 100 characters or fewer.";
      return undefined;
    case "receiver_name":
      if (!value.trim()) return "Receiver name is required.";
      if (value.length > 100) return "Name must be 100 characters or fewer.";
      return undefined;
    case "sender_phone":
    case "receiver_phone": {
      const phone = value.replace(/ /g, "");
      const localPhone = phone.startsWith("+91") ? phone.slice(3) : phone;
      if (!/^[6-9]\d{9}$/.test(localPhone)) {
        return "Enter a 10-digit Indian mobile number starting with 6–9.";
      }
      return undefined;
    }
    case "address":
      if (!value.trim()) return "A delivery address is required.";
      if (value.length > 1000) return "Address must be 1000 characters or fewer.";
      return undefined;
    case "weight_kg": {
      const weightInput = value.trim();
      if (!weightInput) return "Weight is required.";
      if (!/^\d+(?:\.\d{1,3})?$/.test(weightInput)) {
        return "Enter a weight with up to 3 decimal places.";
      }
      const weight = Number(weightInput);
      if (weight <= 0) return "Weight must be greater than 0 kg.";
      if (weight > 50) return "Weight cannot exceed 50 kg.";
      return undefined;
    }
  }
  return undefined;
}

function validateParcelForm(values: ParcelFormValues): Partial<Record<ParcelCreateField, string>> {
  const errors: Partial<Record<ParcelCreateField, string>> = {};
  for (const field of parcelCreateFieldNames) {
    const message = validateParcelField(field, values[field]);
    if (message) errors[field] = message;
  }
  return errors;
}

function getPriceEstimate(weightInput: string): {
  weightChargePaise: number;
  totalPricePaise: number;
} | null {
  const weight = Number(weightInput);
  const decimalPart = weightInput.split(".")[1] ?? "";
  if (
    !Number.isFinite(weight)
    || weight <= 0
    || weight > 50
    || decimalPart.length > 3
  ) {
    return null;
  }

  const weightMilliKg = Math.round(weight * 1000);
  // At three decimal places, Rs 30/kg converts to 3 paise per gram.
  const weightChargePaise = weightMilliKg * 3;
  return {
    weightChargePaise,
    totalPricePaise: 5000 + weightChargePaise,
  };
}

function FormSection({
  icon,
  title,
  description,
  children,
}: {
  icon: AppIconName;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <div className="flex items-start gap-3 border-b border-default px-4 py-4 sm:px-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-secondary text-brand">
          <AppIcon name={icon} size={18} />
        </span>
        <div>
          <h2 className="text-base font-semibold text-primary">{title}</h2>
          <p className="mt-1 text-sm text-secondary">{description}</p>
        </div>
      </div>
      <CardContent className="!p-4 sm:!p-5">{children}</CardContent>
    </Card>
  );
}

export function CreateParcelPage() {
  const [values, setValues] = useState(initialValues);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<ParcelCreateField, string>>
  >({});
  const [touchedFields, setTouchedFields] = useState<
    Partial<Record<ParcelCreateField, boolean>>
  >({});
  const [selectedPosition, setSelectedPosition] = useState<MapPosition | null>(null);
  const [confirmedPosition, setConfirmedPosition] = useState<MapPosition | null>(null);
  const [formattedAddress, setFormattedAddress] = useState("");
  const [geocodeError, setGeocodeError] = useState("");
  const [mapTileError, setMapTileError] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const geocodeRequestVersion = useRef(0);
  const mapTileApiKey = (import.meta.env.VITE_GEOAPIFY_MAP_API_KEY ?? "").trim();
  const hasMapTileApiKey = Boolean(
    mapTileApiKey && !/^(your_|replace-with)/i.test(mapTileApiKey),
  );
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const createMutation = useMutation({
    mutationFn: createParcel,
    onSuccess: async (parcel) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["parcels"] }),
        queryClient.invalidateQueries({ queryKey: ["parcel-summary"] }),
      ]);
      showToast(`Parcel ${parcel.tracking_id} created successfully.`);
      navigate("/admin/parcels", { replace: true });
    },
    onError: (error) => {
      const serverFieldErrors = getParcelCreateFieldErrors(error);
      setFieldErrors(serverFieldErrors);
      const firstServerInvalidField = parcelCreateFieldNames.find((field) => serverFieldErrors[field]);
      if (firstServerInvalidField) {
        setFormError("Please fix the highlighted fields and try again.");
        document.querySelector<HTMLElement>(`[name="${firstServerInvalidField}"]`)?.focus();
      } else {
        setFormError(
          getParcelErrorMessage(error, "Could not create the parcel. Please try again."),
        );
      }
    },
  });

  const priceEstimate = getPriceEstimate(values.weight_kg);

  function updateField(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFormError("");
    if (isParcelCreateField(name)) {
      setFieldErrors((current) => {
        if (!current[name] && !touchedFields[name]) return current;
        const message = validateParcelField(name, value);
        const nextErrors = { ...current };
        if (message) nextErrors[name] = message;
        else delete nextErrors[name];
        return nextErrors;
      });
    }
    if (name === "address") {
      geocodeRequestVersion.current += 1;
      setSelectedPosition(null);
      setConfirmedPosition(null);
      setFormattedAddress("");
      setGeocodeError("");
      setMapTileError(false);
      setIsGeocoding(false);
    }
  }

  function handleBlur(event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    if (!isParcelCreateField(name)) return;
    setTouchedFields((current) => ({ ...current, [name]: true }));
    const message = validateParcelField(name, value);
    setFieldErrors((current) => {
      const nextErrors = { ...current };
      if (message) nextErrors[name] = message;
      else delete nextErrors[name];
      return nextErrors;
    });
  }

  async function findLocation() {
    const address = values.address.trim();
    if (!address) {
      setGeocodeError("Enter a delivery address before finding its location.");
      return;
    }

    const requestVersion = ++geocodeRequestVersion.current;
    setIsGeocoding(true);
    setGeocodeError("");
    try {
      const location = await geocodeAddress(address);
      if (requestVersion !== geocodeRequestVersion.current) return;
      setSelectedPosition([location.latitude, location.longitude]);
      setConfirmedPosition(null);
      setFormattedAddress(location.formatted_address);
      setMapTileError(false);
    } catch (error) {
      if (requestVersion === geocodeRequestVersion.current) {
        setGeocodeError(
          getParcelErrorMessage(
            error,
            "Could not find this address. You can still create the parcel without coordinates.",
          ),
        );
      }
    } finally {
      if (requestVersion === geocodeRequestVersion.current) {
        setIsGeocoding(false);
      }
    }
  }

  function selectLocation(position: MapPosition) {
    setSelectedPosition(position);
    setConfirmedPosition(null);
    setFormattedAddress("");
  }

  function confirmLocation() {
    if (selectedPosition) {
      setConfirmedPosition([selectedPosition[0], selectedPosition[1]]);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createMutation.isPending) return;
    setFormError("");
    setTouchedFields({
      sender_name: true,
      sender_phone: true,
      receiver_name: true,
      receiver_phone: true,
      address: true,
      weight_kg: true,
    });
    const validationErrors = validateParcelForm(values);
    setFieldErrors(validationErrors);
    const firstInvalidField = parcelCreateFieldNames.find((field) => validationErrors[field]);
    if (firstInvalidField) {
      setFormError("Please fix the highlighted fields before creating the parcel.");
      document.querySelector<HTMLElement>(`[name="${firstInvalidField}"]`)?.focus();
      return;
    }
    const parcel: ParcelCreateInput = {
      ...values,
      dest_lat: confirmedPosition?.[0] ?? null,
      dest_lng: confirmedPosition?.[1] ?? null,
    };
    createMutation.mutate(parcel);
  }

  return (
    <AdminShell
      title="Create parcel"
      description="Enter the parcel details and complete delivery address."
      breadcrumbs={[
        { label: "Operations", to: "/admin" },
        { label: "Parcels", to: "/admin/parcels" },
        { label: "Create parcel" },
      ]}
    >
      <form noValidate onSubmit={submit} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          {formError && (
            <Alert severity="error" role="alert">
              {formError}
            </Alert>
          )}
          <FormSection
            icon="users"
            title="Contact details"
            description="Add the people sending and receiving this parcel."
          >
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <TextField
                name="sender_name"
                label="Sender name"
                value={values.sender_name}
                onChange={updateField}
                onBlur={handleBlur}
                required
                error={Boolean(fieldErrors.sender_name)}
                helperText={fieldErrors.sender_name}
                inputProps={{ maxLength: 100 }}
              />
              <TextField
                name="sender_phone"
                label="Sender phone"
                value={values.sender_phone}
                onChange={updateField}
                onBlur={handleBlur}
                required
                error={Boolean(fieldErrors.sender_phone)}
                helperText={fieldErrors.sender_phone || "10-digit Indian mobile number"}
                inputProps={{ inputMode: "tel", maxLength: 15 }}
              />
              <TextField
                name="receiver_name"
                label="Receiver name"
                value={values.receiver_name}
                onChange={updateField}
                onBlur={handleBlur}
                required
                error={Boolean(fieldErrors.receiver_name)}
                helperText={fieldErrors.receiver_name}
                inputProps={{ maxLength: 100 }}
              />
              <TextField
                name="receiver_phone"
                label="Receiver phone"
                value={values.receiver_phone}
                onChange={updateField}
                onBlur={handleBlur}
                required
                error={Boolean(fieldErrors.receiver_phone)}
                helperText={fieldErrors.receiver_phone || "10-digit Indian mobile number"}
                inputProps={{ inputMode: "tel", maxLength: 15 }}
              />
            </div>
          </FormSection>

          <FormSection
            icon="package"
            title="Parcel weight"
            description="Weight determines the final delivery price."
          >
            <TextField
              name="weight_kg"
              label="Weight (kg)"
              type="number"
              value={values.weight_kg}
              onChange={updateField}
              onBlur={handleBlur}
              required
              error={Boolean(fieldErrors.weight_kg)}
              inputProps={{ min: 0.001, max: 50, step: 0.001 }}
              helperText={fieldErrors.weight_kg || "Must be more than 0 kg and no more than 50 kg."}
            />
          </FormSection>

          <FormSection
            icon="pin"
            title="Delivery destination"
            description="Provide a complete address so the delivery team can find the destination."
          >
            <div className="space-y-4">
              <TextField
                name="address"
                label="Complete delivery address"
                value={values.address}
                onChange={updateField}
                onBlur={handleBlur}
                required
                error={Boolean(fieldErrors.address)}
                multiline
                minRows={3}
                placeholder="House or flat, street, area, city, and postal code"
                helperText={fieldErrors.address || "Include a nearby landmark and postal code to help the courier find the address."}
                inputProps={{ maxLength: 1000 }}
              />

              <div className="space-y-3 border-t border-default pt-4">
                <div>
                  <h3 className="text-sm font-semibold text-primary">Optional map location</h3>
                  <p className="mt-1 text-sm leading-5 text-secondary">
                    Search the address, adjust the pin if needed, then confirm it. Parcels can also be created with the address only.
                  </p>
                </div>
                <OutlinedButton
                  type="button"
                  onClick={() => void findLocation()}
                  disabled={!values.address.trim() || isGeocoding || createMutation.isPending}
                  startIcon={<AppIcon name="search" size={16} />}
                >
                  {isGeocoding ? "Finding location..." : "Find location"}
                </OutlinedButton>

                {geocodeError && <Alert severity="warning" role="alert">{geocodeError}</Alert>}

                {selectedPosition && (
                  <div className="space-y-3">
                    {formattedAddress && (
                      <p className="rounded-lg bg-background p-3 text-sm text-secondary">
                        <span className="block text-xs font-semibold text-primary">Matched address</span>
                        <span className="mt-1 block">{formattedAddress}</span>
                      </p>
                    )}
                    <div className="grid gap-3 rounded-lg border border-default p-3 text-sm sm:grid-cols-2">
                      <p>
                        <span className="block text-xs text-secondary">Latitude</span>
                        <span className="font-medium text-primary">{selectedPosition[0].toFixed(6)}</span>
                      </p>
                      <p>
                        <span className="block text-xs text-secondary">Longitude</span>
                        <span className="font-medium text-primary">{selectedPosition[1].toFixed(6)}</span>
                      </p>
                    </div>

                    {hasMapTileApiKey ? (
                      <>
                        {mapTileError && (
                          <Alert severity="warning">
                            Map tiles could not load. Check the Geoapify map key and network connection; you can still use the address without coordinates.
                          </Alert>
                        )}
                        <Suspense
                          fallback={
                            <div className="grid h-80 place-items-center rounded-xl border border-default bg-background text-sm text-secondary">
                              Loading location map...
                            </div>
                          }
                        >
                          <LocationPickerMap
                            position={selectedPosition}
                            tileApiKey={mapTileApiKey}
                            onPositionSelect={selectLocation}
                            onTileError={() => setMapTileError(true)}
                          />
                        </Suspense>
                        <p className="text-xs text-secondary">Click the map or drag the pin to adjust the location.</p>
                      </>
                    ) : (
                      <Alert severity="warning">
                        Map tiles are not configured. Add a restricted `VITE_GEOAPIFY_MAP_API_KEY` to the frontend environment, or create this parcel without coordinates.
                      </Alert>
                    )}

                    {confirmedPosition ? (
                      <Alert severity="success">
                        Location confirmed. These coordinates will be saved with the parcel.
                      </Alert>
                    ) : (
                      <OutlinedButton
                        type="button"
                        onClick={confirmLocation}
                        disabled={createMutation.isPending}
                      >
                        Confirm location
                      </OutlinedButton>
                    )}
                  </div>
                )}
              </div>
            </div>
          </FormSection>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20">
          <Card>
            <div className="border-b border-default px-4 py-4">
              <h2 className="text-base font-semibold text-primary">Price estimate</h2>
              <p className="mt-1 text-xs text-secondary">Transparent pricing based on parcel weight.</p>
            </div>
            <CardContent className="space-y-4 !p-4">
              <div className="rounded-lg bg-brand-secondary p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand">Pricing formula</p>
                <p className="mt-1 text-sm font-semibold text-primary">Rs 50 + (Rs 30 × weight in kg)</p>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-secondary">Base charge</dt>
                  <dd className="font-medium text-primary">{formatRupees(5000)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-secondary">
                    Weight charge
                    <span className="mt-0.5 block text-xs text-muted">
                      {priceEstimate ? `${values.weight_kg} kg × Rs 30/kg` : "Enter a valid parcel weight"}
                    </span>
                  </dt>
                  <dd className="font-medium text-primary">
                    {priceEstimate ? formatRupees(priceEstimate.weightChargePaise) : "—"}
                  </dd>
                </div>
              </dl>

              <div className="rounded-lg border border-default px-3 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-secondary">Estimated total</p>
                <p className="mt-1 text-3xl font-bold text-primary">
                  {priceEstimate ? formatRupees(priceEstimate.totalPricePaise) : "—"}
                </p>
                <p className="mt-1 text-xs text-secondary">For {priceEstimate ? `${values.weight_kg} kg` : "a valid weight"}</p>
              </div>

              <div className="space-y-2 rounded-lg bg-background p-3 text-xs leading-5 text-secondary">
                <p className="font-semibold text-primary">Pricing rules</p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>Weight must be greater than 0 kg and no more than 50 kg.</li>
                  <li>Enter weight up to 3 decimal places.</li>
                  <li>The server calculates the final amount using decimal arithmetic and rounds half up to the nearest paisa.</li>
                  <li>The saved price is stored as whole paise; this preview is only an estimate.</li>
                </ul>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex flex-col gap-2 !p-3">
              {formError && <Alert severity="error" role="alert">{formError}</Alert>}
              <PrimaryButton type="submit" fullWidth disabled={createMutation.isPending} startIcon={<AppIcon name="plus" size={16} />}>
                {createMutation.isPending ? "Creating parcel..." : "Create parcel"}
              </PrimaryButton>
              <OutlinedButton component={Link} to="/admin/parcels" fullWidth disabled={createMutation.isPending}>
                Cancel
              </OutlinedButton>
            </CardContent>
          </Card>
        </aside>
      </form>
    </AdminShell>
  );
}
