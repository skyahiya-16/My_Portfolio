import time

from django import forms
from django.conf import settings
from django.core import signing

from .models import ContactMessage

SALT = "contact-form-started"


class ContactForm(forms.ModelForm):
    # Honeypot: real visitors never see or fill this.
    hp_field = forms.CharField(required=False, widget=forms.TextInput(attrs={"tabindex": "-1", "autocomplete": "new-password"}))
    started = forms.CharField(required=False, widget=forms.HiddenInput)

    class Meta:
        model = ContactMessage
        fields = ["name", "email", "subject", "message"]
        widgets = {
            "name": forms.TextInput(attrs={"autocomplete": "name", "maxlength": 100}),
            "email": forms.EmailInput(attrs={"autocomplete": "email"}),
            "subject": forms.TextInput(attrs={"maxlength": 150}),
            "message": forms.Textarea(attrs={"rows": 6, "maxlength": 4000}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if not self.is_bound:
            self.fields["started"].initial = signing.dumps(int(time.time()), salt=SALT)

    def clean_hp_field(self):
        if self.cleaned_data.get("hp_field"):
            raise forms.ValidationError("Spam detected.")
        return ""

    def clean_message(self):
        msg = self.cleaned_data["message"].strip()
        if len(msg) < 10:
            raise forms.ValidationError("Please write at least 10 characters.")
        return msg

    def clean(self):
        cleaned = super().clean()
        token = self.data.get("started", "")
        try:
            started = signing.loads(token, salt=SALT, max_age=86400)
        except signing.BadSignature:
            raise forms.ValidationError("Your session expired. Please reload the page and try again.")
        if time.time() - started < settings.CONTACT_MIN_FILL_SECONDS:
            raise forms.ValidationError("That was very quick — please wait a moment and send again.")
        return cleaned
