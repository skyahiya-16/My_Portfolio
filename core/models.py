from django.db import models


class Profile(models.Model):
    """Single-row site profile. Everything on the public page that is personal lives here."""

    full_name = models.CharField(max_length=120)
    display_name = models.CharField(max_length=40, help_text="Wordmark / hero headline, e.g. YAHIYA")
    profession = models.CharField(max_length=120)
    headline = models.CharField(max_length=200, blank=True)
    introduction = models.TextField(blank=True)
    biography = models.TextField(blank=True, help_text="Blank lines create paragraphs.")
    interests = models.TextField(blank=True, help_text="Development interests (optional).")
    technical_journey = models.TextField(blank=True, help_text="Optional.")
    positioning = models.CharField(max_length=300, blank=True, help_text="One-sentence positioning statement (optional).")
    location = models.CharField(max_length=120, blank=True)
    availability = models.CharField(max_length=120, blank=True, help_text="Leave blank to hide.")
    portrait = models.ImageField(upload_to="profile/", blank=True, help_text="Your real photograph only.")
    portrait_alt = models.CharField(max_length=200, blank=True)
    resume = models.FileField(upload_to="resume/", blank=True, help_text="PDF. The Resume button appears only when a file is uploaded.")
    favicon = models.ImageField(upload_to="profile/", blank=True)
    public_email = models.EmailField(blank=True, help_text="Shown publicly. Leave blank to hide.")
    website_url = models.URLField(blank=True, help_text="Used for the canonical URL and Open Graph.")
    seo_description = models.CharField(max_length=160, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "profile"

    def __str__(self):
        return self.full_name

    @classmethod
    def load(cls):
        return cls.objects.first()

    @property
    def about_paragraphs(self):
        return [p.strip() for p in self.biography.split("\n\n") if p.strip()]


class SocialLink(models.Model):
    PLATFORMS = [
        ("github", "GitHub"), ("linkedin", "LinkedIn"), ("instagram", "Instagram"),
        ("youtube", "YouTube"), ("x", "X / Twitter"), ("behance", "Behance"),
        ("dribbble", "Dribbble"), ("other", "Other"),
    ]
    platform = models.CharField(max_length=20, choices=PLATFORMS)
    label = models.CharField(max_length=40, blank=True, help_text="Optional custom label.")
    url = models.URLField()
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self):
        return self.name

    @property
    def name(self):
        return self.label or self.get_platform_display()
