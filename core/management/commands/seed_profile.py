"""Load ONLY the details supplied in the project brief. Safe to re-run (idempotent)."""
from datetime import date

from django.core.management.base import BaseCommand

from core.models import Profile
from experience.models import Education
from skills.models import Skill

SKILLS = {
    "backend": ["Python", "Django", "Flask", "REST APIs"],
    "frontend": ["HTML5", "CSS3", "JavaScript", "Bootstrap"],
    "database": ["PostgreSQL", "MySQL", "SQLite"],
    "tools": ["Git", "GitHub", "Docker", "VS Code", "Postman"],
}


class Command(BaseCommand):
    help = "Create the initial profile, skills and education from the supplied brief."

    def handle(self, *args, **opts):
        if not Profile.objects.exists():
            Profile.objects.create(
                full_name="Shaikh Yahiya",
                display_name="YAHIYA",
                profession="Python Full-Stack Developer",
                introduction=(
                    "I build modern web applications, scalable backend systems and interactive "
                    "digital experiences using Python and modern web technologies."
                ),
                location="Mumbai, India",
            )
            self.stdout.write("Created profile.")
        order = 0
        for category, names in SKILLS.items():
            for name in names:
                order += 1
                Skill.objects.get_or_create(name=name, category=category, defaults={"display_order": order})
        if not Education.objects.exists():
            Education.objects.create(
                institution="Mumbai University",
                qualification="B.Sc. Information Technology",
                start_date=date(2023, 1, 1),
                end_date=date(2026, 1, 1),
                description="CGPA: 9.1",
                display_order=1,
            )
        self.stdout.write(self.style.SUCCESS("Seed complete. Add the rest in Django Admin."))
