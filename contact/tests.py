import time

from django.core import signing
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from contact.forms import SALT
from contact.models import ContactMessage

AJAX = {"HTTP_X_REQUESTED_WITH": "XMLHttpRequest"}


def payload(**over):
    data = {"name": "Visitor", "email": "v@example.com", "subject": "Hello", "message": "A long enough message body.",
            "website": "", "started": signing.dumps(int(time.time()) - 10, salt=SALT)}
    data.update(over)
    return data


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class ContactTests(TestCase):
    def setUp(self):
        cache.clear()
        self.url = reverse("contact:submit")

    def test_valid_message_is_stored_and_confirmed(self):
        r = self.client.post(self.url, payload(), **AJAX)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["ok"])
        self.assertEqual(ContactMessage.objects.count(), 1)
        self.assertFalse(ContactMessage.objects.get().is_read)

    def test_invalid_is_rejected_and_not_stored(self):
        r = self.client.post(self.url, payload(email="nope", message="short"), **AJAX)
        self.assertEqual(r.status_code, 400)
        self.assertFalse(r.json()["ok"])
        self.assertIn("email", r.json()["errors"])
        self.assertEqual(ContactMessage.objects.count(), 0)

    def test_honeypot_blocks_bots(self):
        r = self.client.post(self.url, payload(website="http://spam"), **AJAX)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(ContactMessage.objects.count(), 0)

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
