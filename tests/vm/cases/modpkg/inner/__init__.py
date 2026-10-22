from ..base import Base


class Child(Base):
    def who(self):
        return "child of " + super().who()
