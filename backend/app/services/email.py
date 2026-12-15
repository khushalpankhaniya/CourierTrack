import smtplib
from email.message import EmailMessage

from app.core.config import settings


def send_email(to: str, subject: str, body: str) -> None:
    """Print mail locally or send it over configured STARTTLS SMTP outside development."""
    if settings.env == "dev":
        print(f"To: {to}\nSubject: {subject}\n\n{body}")
        return
    if not settings.smtp_host:
        raise RuntimeError("SMTP_HOST must be configured outside ENV=dev.")

    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
        smtp.starttls()
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password or "")
        smtp.send_message(message)
