import base64
import os
import threading
import requests
from datetime import timedelta
from fpdf import FPDF
from django.conf import settings
from django.core.mail import EmailMessage, EmailMultiAlternatives, get_connection
from django.db import transaction
from django.db.models import Q
from django.utils import timezone


def format_indian_phone(phone):
    digits = ''.join(filter(str.isdigit, str(phone)))
    if len(digits) >= 10:
        return '91' + digits[-10:]
    return digits


def _safe_text(val):
    return str(val or '').encode('latin-1', 'ignore').decode('latin-1')


def generate_invoice_pdf(payment):
    """Har payment ke liye clean PDF Invoice bytes banata hai."""
    gym = payment.gym
    member = payment.member
    inv_no = payment.invoice_number or f"INV-{payment.id}"
    pay_date = payment.payment_date.strftime('%d-%b-%Y %I:%M %p')
    valid_till = member.expiry_date.strftime('%d-%b-%Y')
    pending_due = float(member.pending_due)

    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)

    # Top Dark Header (Gym Branding)
    pdf.set_fill_color(17, 24, 39)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 20)
    pdf.cell(0, 14, _safe_text(gym.gym_name), fill=True, align="C", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "", 10)
    header_sub = f"{gym.address or ''}  |  Ph: {gym.phone}".strip(" |")
    pdf.cell(0, 8, _safe_text(header_sub), fill=True, align="C", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(8)
    pdf.set_text_color(17, 24, 39)

    pdf.set_font("Helvetica", "B", 14)
    pdf.cell(0, 10, "FEE RECEIPT / INVOICE", align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(95, 7, f"Invoice To: {_safe_text(member.name)}")
    pdf.cell(95, 7, f"Invoice No: {_safe_text(inv_no)}", align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "", 10)
    pdf.cell(95, 7, f"Phone: {_safe_text(member.phone)}")
    pdf.cell(95, 7, f"Date: {pay_date}", align="R", new_x="LMARGIN", new_y="NEXT")

    if member.email:
        pdf.cell(0, 7, f"Email: {_safe_text(member.email)}", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)

    pdf.set_fill_color(243, 244, 246)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(120, 10, "Description", border=1, fill=True)
    pdf.cell(70, 10, "Details", border=1, fill=True, align="R", new_x="LMARGIN", new_y="NEXT")

    rows = [
        ("Membership Plan", f"{member.plan_months} Month(s)"),
        ("Payment Mode", str(payment.payment_mode).upper()),
        ("Total Plan Fees", f"Rs. {float(member.fees_amount):.2f}"),
        ("Amount Paid", f"Rs. {float(payment.amount):.2f}"),
        ("Pending Balance", f"Rs. {pending_due:.2f}"),
        ("Membership Valid Till", valid_till),
    ]

    for label, value in rows:
        is_paid_row = (label == "Amount Paid")
        if is_paid_row:
            pdf.set_fill_color(240, 253, 244)
            pdf.set_font("Helvetica", "B", 11)
        else:
            pdf.set_fill_color(255, 255, 255)
            pdf.set_font("Helvetica", "", 11)

        pdf.cell(120, 10, label, border=1, fill=is_paid_row)
        pdf.cell(70, 10, value, border=1, fill=is_paid_row, align="R", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(8)

    if gym.upi_id:
        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(0, 8, f"Gym UPI ID: {_safe_text(gym.upi_id)}", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)
    pdf.set_text_color(107, 114, 128)
    pdf.set_font("Helvetica", "I", 10)
    pdf.cell(0, 8, f"Thank you for training with {_safe_text(gym.gym_name)}!", align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, "This is a computer-generated receipt.", align="C", new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


def send_whatsapp_api(phone, text_message, gym=None):
    """Pehle us Gym ka apna WhatsApp API check karta hai, warna platform default (.env) use karta hai."""
    token = ''
    phone_id = ''

    if gym and gym.whatsapp_token and gym.whatsapp_phone_id:
        token = gym.whatsapp_token.strip()
        phone_id = gym.whatsapp_phone_id.strip()
    else:
        token = getattr(settings, 'WHATSAPP_TOKEN', '')
        phone_id = getattr(settings, 'WHATSAPP_PHONE_ID', '')

    if not token or not phone_id:
        print(f"[WhatsApp Skipped - Not configured for {gym.gym_name if gym else 'System'}] To: {phone}")
        return False

    url = f"https://graph.facebook.com/v19.0/{phone_id}/messages"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": format_indian_phone(phone),
        "type": "text",
        "text": {"body": text_message}
    }
    try:
        res = requests.post(url, json=payload, headers=headers, timeout=10)
        if res.status_code in [200, 201]:
            print(f"[WhatsApp Sent from {gym.gym_name if gym else 'System'}] To: {phone}")
            return True
        print(f"[WhatsApp API Failed]: {res.text}")
        return False
    except Exception as e:
        print(f"[WhatsApp API Error]: {e}")
        return False


def send_html_email(to_email, subject, plain_text, html_content, pdf_attachment=None, gym=None):
    """Agar Google Webhook set hai toh HTTPS se bhejta hai, warna SMTP use karta hai."""
    if not to_email:
        return False

    using_own = bool(gym and gym.smtp_email and gym.smtp_app_password)
    from_name = (getattr(gym, 'gym_name', '') or "GymMate").strip()
    owner_reply_email = (
        getattr(gym, 'smtp_email', '')
        or getattr(gym, 'email', '')
        or ''
    ).strip()
    webhook_url = os.environ.get('GOOGLE_MAIL_WEBHOOK_URL', '').strip()

    if webhook_url:
        try:
            payload = {
                "secret": "gymmate-mail-2026",
                "to": to_email,
                "subject": subject,
                "body": plain_text,
                "htmlBody": html_content,
                "fromName": from_name,
                "replyTo": owner_reply_email,
            }
            if pdf_attachment:
                filename, pdf_bytes = pdf_attachment
                payload["pdfFilename"] = filename
                payload["pdfBase64"] = base64.b64encode(pdf_bytes).decode("utf-8")

            res = requests.post(webhook_url, json=payload, timeout=20)
            if res.status_code == 200 and '"ok":true' in res.text.replace(" ", ""):
                print(f"[Email Sent via Google Webhook] -> To: {to_email}")
                return True
            print(f"[Google Webhook Failed]: {res.status_code} {res.text}")
            return False
        except Exception as e:
            print(f"[Google Webhook Error]: {e}")
            return False

    if using_own:
        sender = gym.smtp_email.strip()
        password = gym.smtp_app_password.replace(' ', '')
    else:
        sender = getattr(settings, 'EMAIL_HOST_USER', '') or getattr(settings, 'DEFAULT_FROM_EMAIL', '')
        password = getattr(settings, 'EMAIL_HOST_PASSWORD', '').replace(' ', '')

    if not sender or not password:
        print(f"[Email Skipped - Gmail not configured for {gym.gym_name if gym else 'System'}] To: {to_email}")
        return False

    reply_to_list = [owner_reply_email] if owner_reply_email else None

    try:
        connection = get_connection(
            backend='django.core.mail.backends.smtp.EmailBackend',
            host='smtp.gmail.com',
            port=587,
            username=sender,
            password=password,
            use_tls=True,
            fail_silently=False,
        )
        msg = EmailMultiAlternatives(
            subject=subject,
            body=plain_text,
            from_email=f"{from_name} <{sender}>",
            to=[to_email],
            reply_to=reply_to_list,
            connection=connection,
        )
        msg.attach_alternative(html_content, "text/html")

        if pdf_attachment:
            filename, pdf_bytes = pdf_attachment
            msg.attach(filename, pdf_bytes, "application/pdf")

        msg.send(fail_silently=False)
        source_tag = "Own Gym Gmail" if using_own else "Platform Fallback with Gym Name & Reply-To"
        print(f"[Email Sent via {source_tag}] From: {from_name} <{sender}> -> To: {to_email}")
        return True
    except Exception as e:
        print(f"[Email Error]: {e}")
        return False


def send_gym_email(gym, subject, body, to_emails, pdf_bytes=None, pdf_filename=None):
    recipients = [str(e).strip() for e in (to_emails or []) if str(e).strip()]
    if not recipients:
        return False

    gym_name = (getattr(gym, 'gym_name', '') or 'GymMate').strip()
    owner_email = (
        getattr(gym, 'smtp_email', '')
        or getattr(gym, 'email', '')
        or ''
    ).strip()
    app_password = (
        getattr(gym, 'smtp_password', '')
        or getattr(gym, 'smtp_app_password', '')
        or ''
    ).replace(' ', '').strip()

    try:
        if owner_email and app_password:
            connection = get_connection(
                backend='django.core.mail.backends.smtp.EmailBackend',
                host='smtp.gmail.com',
                port=587,
                username=owner_email,
                password=app_password,
                use_tls=True,
                fail_silently=False,
            )
            from_header = f"{gym_name} <{owner_email}>"
            reply_to = [owner_email]
        else:
            connection = None
            server_email = (
                getattr(settings, 'DEFAULT_FROM_EMAIL', '')
                or getattr(settings, 'EMAIL_HOST_USER', '')
                or 'noreply@gymmate.in'
            )
            from_header = f"{gym_name} <{server_email}>"
            reply_to = [owner_email] if owner_email else []

        msg = EmailMessage(
            subject=subject,
            body=body,
            from_email=from_header,
            to=recipients,
            reply_to=reply_to,
            connection=connection,
        )

        if pdf_bytes and pdf_filename:
            msg.attach(pdf_filename, pdf_bytes, 'application/pdf')

        msg.send(fail_silently=False)
        return True
    except Exception as e:
        print(f"[send_gym_email Error]: {e}")
        return False


def _deliver_invoice_task(payment_id):
    from .models import Payment
    payment = Payment.objects.select_related('gym', 'member').filter(id=payment_id).first()
    if not payment:
        print(f"[Invoice Skipped] Payment ID {payment_id} not found")
        return

    gym = payment.gym
    member = payment.member
    inv_no = payment.invoice_number or f"INV-{payment.id}"
    valid_till = member.expiry_date.strftime('%d-%b-%Y')
    pending_due = float(member.pending_due)

    pdf_bytes = generate_invoice_pdf(payment)

    subject = f"Fee Invoice ({inv_no}) - {gym.gym_name}"
    plain_text = (
        f"Namaste {member.name},\n"
        f"{gym.gym_name} mein aapki Rs.{payment.amount} fees receive ho gayi hai.\n"
        f"Aapki PDF Invoice is email ke saath attach hai.\n"
        f"Invoice No: {inv_no}\nPlan: {member.plan_months} Month(s)\n"
        f"Valid Till: {valid_till}\nPending Due: Rs.{pending_due}\nDhanyavaad!"
    )
    html_content = (
        f"<p>Namaste <strong>{member.name}</strong>,</p>"
        f"<p><strong>{gym.gym_name}</strong> mein aapki <strong>₹{payment.amount}</strong> fees receive ho gayi hai.</p>"
        f"<p>Aapki official <strong>PDF Invoice ({inv_no}.pdf)</strong> is email ke saath attach ki gayi hai.</p>"
        f"<p>Valid Till: <strong>{valid_till}</strong> | Pending Balance: <strong>₹{pending_due}</strong></p>"
        f"<p>Dhanyavaad!<br><strong>{gym.gym_name}</strong></p>"
    )

    if member.email:
        send_html_email(
            member.email,
            subject,
            plain_text,
            html_content,
            pdf_attachment=(f"{inv_no}.pdf", pdf_bytes),
            gym=gym
        )

    wa_msg = (
        f"*{gym.gym_name}* - Fee Invoice ({inv_no})\n\n"
        f"Namaste *{member.name}*,\n"
        f"Aapki ₹{payment.amount} ({payment.payment_mode.upper()}) fees receive ho gayi hai.\n"
        f"• Plan: {member.plan_months} Month(s)\n"
        f"• Pending Due: ₹{pending_due}\n"
        f"• Valid Till: {valid_till}\n\n"
        f"Thank you for training with {gym.gym_name}!"
    )
    send_whatsapp_api(member.phone, wa_msg, gym=gym)


def send_payment_invoice_async(payment_id):
    def _start_thread():
        thread = threading.Thread(target=_deliver_invoice_task, args=(payment_id,))
        thread.daemon = True
        thread.start()

    transaction.on_commit(_start_thread)


def run_daily_automations():
    """Har subah 9 baje chalne wala automatic reminder engine (har gym ka alag sender use karega)."""
    from .models import Gym, Member

    today = timezone.now().date()
    in_3_days = today + timedelta(days=3)
    seven_days_ago = today - timedelta(days=7)

    active_gyms = Gym.objects.exclude(subscription_status='expired').filter(subscription_expiry__gte=today)
    stats = {'expiry_alerts': 0, 'due_alerts': 0, 'absent_alerts': 0}

    for gym in active_gyms:
        expiring_members = Member.objects.filter(gym=gym, status='active', expiry_date=in_3_days)
        for m in expiring_members:
            msg = (
                f"Namaste {m.name}, {gym.gym_name} mein aapka membership plan "
                f"{m.expiry_date.strftime('%d-%b-%Y')} ko expire ho raha hai. "
                f"Kripya time par renew kar lein!"
            )
            if m.email:
                send_html_email(m.email, f"Plan Expiry Reminder - {gym.gym_name}", msg, f"<p>{msg}</p>", gym=gym)
            send_whatsapp_api(m.phone, msg, gym=gym)
            stats['expiry_alerts'] += 1

        due_members = Member.objects.filter(gym=gym).filter(
            Q(status='expired', expiry_date=today - timedelta(days=1)) |
            Q(fees_amount__gt=0)
        )
        for m in due_members:
            if m.pending_due > 0 and (today - m.join_date).days % 3 == 0:
                msg = (
                    f"Namaste {m.name}, {gym.gym_name} mein aapki ₹{m.pending_due} balance fees pending hai. "
                    f"{f'UPI ID: {gym.upi_id}' if gym.upi_id else 'Kripya jald clear karein.'}"
                )
                if m.email:
                    send_html_email(m.email, f"Pending Fee Reminder - {gym.gym_name}", msg, f"<p>{msg}</p>", gym=gym)
                send_whatsapp_api(m.phone, msg, gym=gym)
                stats['due_alerts'] += 1

        absent_members = Member.objects.filter(
            gym=gym,
            status='active',
            last_attendance_date=seven_days_ago
        )
        for m in absent_members:
            msg = (
                f"Namaste {m.name}! {gym.gym_name} mein pichle 7 din se aap workout ke liye nahi aaye. "
                f"Sab theek hai na? Aaj gym zaroor aayein!"
            )
            if m.email:
                send_html_email(m.email, f"We Miss You at {gym.gym_name}!", msg, f"<p>{msg}</p>", gym=gym)
            send_whatsapp_api(m.phone, msg, gym=gym)
            stats['absent_alerts'] += 1

    print(f"[Daily Automation Complete]: {stats}")
    return stats