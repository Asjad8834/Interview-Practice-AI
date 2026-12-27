const BrandLogo = ({ innerFill = "white" }) => (
  <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <path
      d="M9 3L20 7L31 3L37 9L33 20L37 31L31 37L20 33L9 37L3 31L7 20L3 9Z"
      fill="currentColor"
    />
    <path d="M15 15H25V25H15V15Z" fill={innerFill} />
  </svg>
);

export default BrandLogo;
