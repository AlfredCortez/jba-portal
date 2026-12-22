// The JBA canopy mark from the business website: two posts and a red canopy.
// "light" swaps the navy posts to white so it shows up on the dark header.
export default function Logo({ light = false, className = "logo-mark" }) {
  return (
    <svg className={className} viewBox="0 0 48 44" aria-hidden="true">
      <path d="M2 2h9v40H2zM37 23h5v19h-5z" fill={light ? "#ffffff" : "#17364c"} />
      <path d="M11 8l36 9v7L11 15z" fill="#d8432e" />
    </svg>
  );
}
