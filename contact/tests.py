import time
from unittest.mock import patch

from django.core import mail
from django.core import signing
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from contact.forms import SALT
from contact.models import ContactMessage

AJAX = {"HTTP_X_REQUESTED_WITH": "XMLHttpRequest"}


def payload(**over):
    data = {"name": "Visitor", "email": "v@example.com", "subject": "Hello", "message": "A long enough message body.",
            "hp_field": "", "started": signing.dumps(int(time.time()) - 10, salt=SALT)}
    data.update(over)
    return data


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class ContactTests(TestCase):
    def setUp(self):
        cache.clear()
        self.url = reverse("contact:submit")

    @override_settings(CONTACT_NOTIFICATION_EMAIL="owner@example.com", DEFAULT_FROM_EMAIL="from@example.com",
                       EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_valid_message_sends_notification(self):
        with patch("contact.views.send_mail") as mocked:
            r = self.client.post(self.url, payload(), **AJAX)
        self.assertEqual(r.status_code, 200)
        mocked.assert_called_once()
        kwargs = mocked.call_args.kwargs
        self.assertEqual(kwargs["subject"], "New Portfolio Contact Message")
        self.assertEqual(kwargs["recipient_list"], ["owner@example.com"])
        self.assertIn("Visitor", kwargs["message"])
        self.assertIn("v@example.com", kwargs["message"])
        self.assertIn("A long enough message body.", kwargs["message"])

    def test_valid_message_is_stored_and_confirmed(self):
        r = self.client.post(self.url, payload(), **AJAX)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["ok"])
        self.assertEqual(ContactMessage.objects.count(), 1)
        self.assertFalse(ContactMessage.objects.get().is_read)

    @override_settings(CONTACT_NOTIFICATION_EMAIL="owner@example.com",
                       EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_notification_content_and_recipient(self):
        self.client.post(self.url, payload(name="Alice", email="alice@site.io", subject="Job offer",
                                          message="I would like to discuss a project."), **AJAX)
        self.assertEqual(len(mail.outbox), 1)
        email = mail.outbox[0]
        self.assertEqual(email.subject, "New Portfolio Contact Message")
        self.assertEqual(email.to, ["owner@example.com"])
        self.assertIn("Alice", email.body)
        self.assertIn("alice@site.io", email.body)
        self.assertIn("Job offer", email.body)
        self.assertIn("I would like to discuss a project.", email.body)
        self.assertRegex(email.body, r"Submitted: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}")

    @override_settings(CONTACT_NOTIFICATION_EMAIL="owner@example.com",
                       EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_email_failure_preserves_message_and_success_response(self):
        with patch("contact.views.send_mail", side_effect=Exception("SMTP down")) as mocked:
            r = self.client.post(self.url, payload(), **AJAX)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["ok"])
        self.assertEqual(ContactMessage.objects.count(), 1)
        mocked.assert_called_once()

    @override_settings(CONTACT_NOTIFICATION_EMAIL="")
    def test_no_notification_without_recipient(self):
        with patch("contact.views.send_mail") as mocked:
            r = self.client.post(self.url, payload(), **AJAX)
        self.assertEqual(r.status_code, 200)
        mocked.assert_not_called()

    def test_invalid_is_rejected_and_not_stored(self):
        r = self.client.post(self.url, payload(email="nope", message="short"), **AJAX)
        self.assertEqual(r.status_code, 400)
        self.assertFalse(r.json()["ok"])
        self.assertIn("email", r.json()["errors"])
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_honeypot_blocks_bots(self):
        r = self.client.post(self.url, payload(hp_field="http://spam"), **AJAX)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_empty_honeypot_is_accepted(self):
        r = self.client.post(self.url, payload(hp_field=""), **AJAX)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["ok"])
        self.assertEqual(ContactMessage.objects.count(), 1)

    def test_non_empty_honeypot_is_rejected_even_if_other_fields_valid(self):
        r = self.client.post(self.url, payload(hp_field="leaked-value"), **AJAX)
        self.assertEqual(r.status_code, 400)
        self.assertFalse(r.json()["ok"])
        self.assertIn("general", r.json()["errors"])
        self.assertIn("Spam detected", r.json()["errors"]["general"][0])
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_honeypot_field_is_not_shown_to_visitors(self):
        r = self.client.get(reverse("core:home"))
        self.assertContains(r, 'id="id_hp_field"')
        self.assertContains(r, 'autocomplete="new-password"')
        self.assertNotContains(r, 'name="website"')

    def test_too_fast_and_forged_token_blocked(self):
        fast = payload(started=signing.dumps(int(time.time()), salt=SALT))
        self.assertEqual(self.client.post(self.url, fast, **AJAX).status_code, 400)
        self.assertEqual(self.client.post(self.url, payload(started="forged"), **AJAX).status_code, 400)
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_rate_limit(self):
        for _ in range(5):
            self.assertEqual(self.client.post(self.url, payload(), **AJAX).status_code, 200)
        self.assertEqual(self.client.post(self.url, payload(), **AJAX).status_code, 429)
        self.assertEqual(ContactMessage.objects.count(), 5)

    def test_get_not_allowed(self):
        self.assertEqual(self.client.get(self.url).status_code, 405)

    def test_non_js_fallback_redirects_with_message(self):
        r = self.client.post(self.url, payload(), follow=True)
        self.assertContains(r, "message has been received")

    def test_admin_mark_read(self):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        User.objects.create_superuser("admin", "a@a.co", "pw-for-tests-only")
        self.client.login(username="admin", password="pw-for-tests-only")
        m = ContactMessage.objects.create(name="n", email="e@e.co", subject="s", message="m" * 12)
        r = self.client.post(reverse("admin:contact_contactmessage_changelist"),
                             {"action": "mark_read", "_selected_action": [m.pk]})
        self.assertEqual(r.status_code, 302)
        m.refresh_from_db()
        self.assertTrue(m.is_read)
