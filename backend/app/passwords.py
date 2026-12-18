"""Password strength rules for new passwords. Mirrored by frontend/src/shared/lib/password.ts."""

COMMON_PASSWORDS = {
    "password",
    "password1",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "qwertyuiop",
    "iloveyou",
    "11111111",
    "00000000",
    "abc12345",
    "abcd1234",
    "letmein1",
    "welcome1",
    "admin123",
    "football",
    "baseball",
    "sunshine",
    "princess",
    "monkey123",
    "dragon123",
    "passw0rd",
    "p@ssw0rd",
    "p@ssword",
    "trustno1",
    "superman",
    "starwars",
    "whatever",
    "computer",
    "demo1234",
    "michael1",
    "pakistan",
    "pakistan1",
    "asdfghjk",
    "zxcvbnm1",
    "1q2w3e4r",
    "qazwsx123",
    "changeme",
}


def password_problem(password: str, name: str = "", email: str = "") -> str | None:
    """Return why a new password is too weak, or None. Mirrored by the sign-up meter."""
    if len(password) < 8:
        return "Password must be at least 8 characters."
    if password.strip() != password:
        return "Password cannot start or end with a space."
    lowered = password.lower()
    if lowered in COMMON_PASSWORDS or len(set(lowered)) < 4:
        return "This password is too common or easy to guess."
    classes = sum(
        [
            any(c.islower() for c in password),
            any(c.isupper() for c in password),
            any(c.isdigit() for c in password),
            any(not c.isalnum() for c in password),
        ]
    )
    if len(password) < 12 and classes < 3:
        return "Use 12 or more characters, or mix upper and lower case letters, numbers and symbols."
    personal = [email.split("@")[0].lower()] + [part.lower() for part in name.split()]
    if any(len(p) >= 3 and p in lowered for p in personal):
        return "Password must not contain your name or email."
    return None
