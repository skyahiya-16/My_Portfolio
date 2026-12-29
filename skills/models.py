from django.db import models


class Skill(models.Model):
    CATEGORIES = [
        ("backend", "Backend Development"),
        ("frontend", "Frontend Development"),
        ("database", "Database"),
        ("tools", "Development Tools"),
    ]
    name = models.CharField(max_length=60)
    category = models.CharField(max_length=20, choices=CATEGORIES)
    icon = models.CharField(max_length=40, blank=True, help_text="Optional Lucide icon name, e.g. database, code-2, git-branch.")
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["display_order", "name"]
        unique_together = [("name", "category")]

    def __str__(self):
        return self.name
