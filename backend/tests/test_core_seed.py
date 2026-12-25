import unittest
from unittest.mock import patch

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.auth.models import AccountType, AppUser
from app.db.seed import seed_core_data
from app.db.session import Base
from app.locations.models import City, Country
from app.profiles.models import Profile, ProfilePermission


class CoreSeedTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(
            self.engine,
            tables=[
                Country.__table__,
                City.__table__,
                AccountType.__table__,
                Profile.__table__,
                ProfilePermission.__table__,
                AppUser.__table__,
            ],
        )
        self.session = Session(self.engine)

    def tearDown(self) -> None:
        self.session.close()
        self.engine.dispose()

    def _count(self, model) -> int:
        return self.session.scalar(select(func.count()).select_from(model))

    def test_seed_is_idempotent(self) -> None:
        with patch("app.db.seed.ensure_admin_user", return_value=None):
            first = seed_core_data(self.session)
            second = seed_core_data(self.session)

        self.assertEqual(first, second)
        self.assertEqual(2, self._count(AccountType))
        self.assertEqual(4, self._count(Profile))
        self.assertEqual(38, self._count(ProfilePermission))
        self.assertEqual(1, self._count(Country))
        self.assertEqual(11, self._count(City))
        seeded_cities = {
            city.name for city in self.session.scalars(select(City)).all()
        }
        self.assertTrue({
            "Puente Nacional",
            "Guavatá",
            "Vélez",
            "Bolívar",
            "La Belleza",
            "Jesús María",
            "Sucre",
            "Landázuri",
            "Cimitarra",
        }.issubset(seeded_cities))


if __name__ == "__main__":
    unittest.main()
