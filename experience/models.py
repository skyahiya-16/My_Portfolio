from django.db import models


class _Period(models.Model):
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_current = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        abstract = True
        ordering = ["display_order", "-start_date"]

    @property
    def period(self):
        def fmt(d, with_month):
            return d.strftime("%b %Y") if with_month else d.strftime("%Y")
        parts = []
        if self.start_date:
            parts.append(fmt(self.start_date, True))
        if self.is_current:
            parts.append("Present")
        elif self.end_date:
            parts.append(fmt(self.end_date, True))
        return " – ".join(parts)


class Experience(_Period):
    organization = models.CharField(max_length=120)
    role = models.CharField(max_length=120)
    location = models.CharField(max_length=120, blank=True)

    def __str__(self):
        return f"{self.role} — {self.organization}"


class Education(_Period):
    institution = models.CharField(max_length=160)
    qualification = models.CharField(max_length=160)

    class Meta(_Period.Meta):
        verbose_name_plural = "education"

    def __str__(self):
        return f"{self.qualification} — {self.institution}"

    @property
    def period(self):  # education shows years only
        a = self.start_date.year if self.start_date else None
        b = "Present" if self.is_current else (self.end_date.year if self.end_date else None)
        return " – ".join(str(x) for x in (a, b) if x)


class Milestone(_Period):
    title = models.CharField(max_length=160)
    source = models.CharField(max_length=160, blank=True, help_text="Course, platform or context (optional).")

    def __str__(self):
        return self.title


class Award(models.Model):
    title = models.CharField(max_length=160)
    issuer = models.CharField(max_length=160, blank=True)
    year = models.PositiveIntegerField(null=True, blank=True)
    description = models.TextField(blank=True)
    proof_url = models.URLField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["display_order", "-year"]

    def __str__(self):
        return self.title


class Testimonial(models.Model):
    quote = models.TextField()
    author = models.CharField(max_length=120)
    role = models.CharField(max_length=160, blank=True)
    is_approved = models.BooleanField(default=False, help_text="Tick only when you have the author's permission.")
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self):
        return f"{self.author}"
