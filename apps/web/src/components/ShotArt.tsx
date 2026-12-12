// Original SVG previs artwork. Deliberately illustrated, never presented as generated production media.
export function ShotArt({
  index = 0,
  character = "both",
  className = "",
}: {
  index?: number;
  character?: string;
  className?: string;
}) {
  const close = index % 5 === 1;
  const reverse = index === 32;
  return (
    <svg
      className={className}
      viewBox="0 0 640 360"
      role="img"
      aria-label="Original illustrated cat-and-gate previs placeholder"
    >
      <defs>
        <linearGradient id={`sky${index}`} x2="0" y2="1">
          <stop stopColor="#8d9c8b" />
          <stop offset="1" stopColor="#ded1a2" />
        </linearGradient>
        <linearGradient id={`ground${index}`} x2="0.3" y2="1">
          <stop stopColor="#68724d" />
          <stop offset="1" stopColor="#333e32" />
        </linearGradient>
        <radialGradient id={`light${index}`}>
          <stop stopColor="#f9d391" stopOpacity=".4" />
          <stop offset="1" stopColor="#eab16a" stopOpacity="0" />
        </radialGradient>
        <filter id={`grain${index}`}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".6"
            numOctaves="3"
            seed={index + 1}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope=".1" />
          </feComponentTransfer>
          <feBlend in="SourceGraphic" mode="soft-light" />
        </filter>
      </defs>
      <g filter={`url(#grain${index})`}>
        <path fill={`url(#sky${index})`} d="M0 0h640v360H0z" />
        <path
          fill="#536347"
          d="M0 130Q50 50 100 122Q160 65 210 132Q280 80 340 133Q420 70 480 125Q550 55 640 115V240H0z"
        />
        <path fill={`url(#ground${index})`} d="M0 205Q320 170 640 220V360H0z" />
        <path fill="#a59a78" d="m220 360 75-160h65l100 160z" />
        <g
          transform={
            close
              ? "translate(-160,-90) scale(1.55)"
              : reverse
                ? "translate(640,0) scale(-1,1)"
                : ""
          }
        >
          <path fill="#8b8979" d="M80 45h40v270H80zM520 45h40v270h-40z" />
          <path fill="#aaa38b" d="M74 40h52v18H74zM514 40h52v18h-52z" />
          <g stroke="#242b29" strokeWidth="6" fill="none">
            <path d="M125 70h390v225H125z" />
            {[155, 195, 235, 275, 315, 355, 395, 435, 475].map((x) => (
              <path key={x} d={`M${x} 74v217`} />
            ))}
            <circle cx="320" cy="164" r="64" fill="#56604c" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <path
                key={a}
                transform={`rotate(${a} 320 164)`}
                d="M320 100V75"
              />
            ))}
          </g>
          {character !== "van" && (
            <g transform="translate(320,171)">
              <path
                d="M-40-20-45-64-12-45Q0-50 16-44L45-64 40-15Q64 37 21 51H-25Q-65 30-40-20"
                fill="#a27a50"
                stroke="#6f543c"
                strokeWidth="2"
              />
              <path
                d="M-45 3Q-24-8 0 13Q25-8 46 5L40 31Q0 66-40 31z"
                fill="#e4dccc"
              />
              <path
                d="M-16-47-8-23M8-46 12-23M-32-39-23-19M32-39 24-19"
                stroke="#4e4435"
                strokeWidth="6"
              />
              <ellipse cx="-20" cy="-3" rx="9" ry="5" fill="#b8cb65" />
              <ellipse cx="20" cy="-3" rx="9" ry="5" fill="#b8cb65" />
              <path d="M-20-7v8M20-7v8" stroke="#182822" strokeWidth="4" />
              <path d="m-7 13 7 7 7-7z" fill="#d69c96" />
              <path
                d="M0 20v9m0 0-10 4m10-4 10 4"
                fill="none"
                stroke="#7b6358"
                strokeWidth="2"
              />
              <path
                d="m-13 22-47-3m47 10-47 6m73-13 47-3m-47 10 47 6"
                stroke="#ddd6bc"
                strokeWidth="1.4"
              />
            </g>
          )}
          {character !== "map" && (
            <g transform={`translate(${index % 3 === 0 ? 443 : 455},270)`}>
              <ellipse cx="0" cy="18" rx="31" ry="49" fill="#514d3b" />
              <path
                d="M-27-26-29-57-8-40Q0-44 11-40L30-57 28-24Q43 15 0 19Q-42 15-27-26"
                fill="#6d6951"
              />
              <path
                d="M-13-39-7-15M8-39 11-15M-25-27-15-12M25-27 17-12M-27 27l18 5M-27 42l18 5M27 27l-18 5M27 42l-18 5"
                stroke="#343c31"
                strokeWidth="6"
              />
              <ellipse cx="-13" cy="-8" rx="6" ry="5" fill="#d6ad55" />
              <ellipse cx="13" cy="-8" rx="6" ry="5" fill="#d6ad55" />
              <path d="m-4 3 4 5 4-5z" fill="#42392e" />
              <path
                d="M-20 50Q-65 35-50 6"
                fill="none"
                stroke="#514d3b"
                strokeWidth="12"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
        <ellipse
          cx="120"
          cy="40"
          rx="300"
          ry="250"
          fill={`url(#light${index})`}
        />
        <path fill="#18231f" opacity=".18" d="M0 320h640v40H0z" />
      </g>
    </svg>
  );
}
