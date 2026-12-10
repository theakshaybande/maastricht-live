interface BrandMarkProps {
  className?: string;
}

/**
 * Illustrated miniature emblem for Maastricht Live:
 * Warm ivory tile with turquoise Maas river ribbon and terracotta Sint Servaasbrug arches.
 */
export function BrandMark({ className = 'h-6 w-6' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        fill="#F8F3E6"
        stroke="#D8CBB4"
        strokeWidth="1.25"
      />
      {/* Turquoise Maas river curve */}
      <path
        d="M17.8 5.5C14.3 9.8 14.5 13.8 16.5 17C18.5 20.2 18.2 23.2 14.8 26.5"
        stroke="#5EB8BF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Terracotta stone arch bridge span */}
      <path
        d="M6.5 16.5H25.5"
        stroke="#C96D56"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M8.5 16.5C8.5 14.2 10.2 12.8 12 12.8C13.8 12.8 15.5 14.2 15.5 16.5M16.5 16.5C16.5 14.2 18.2 12.8 20 12.8C21.8 12.8 23.5 14.2 23.5 16.5"
        stroke="#D98B75"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Soft sage riverside park dot */}
      <circle cx="10.2" cy="9.5" r="2" fill="#8BC08B" />
    </svg>
  );
}
