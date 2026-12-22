// "marie.claire" -> "MC", for the avatars
export const initials = (name = "") =>
    name
        .split(/[\s._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("") || "?";
