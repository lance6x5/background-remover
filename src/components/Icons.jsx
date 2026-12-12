// Clearcut's cutter's-bench icon set: 24 px grid, 1.75 px round strokes, drawn for this app.

function Icon({ size = 20, children, className = '', ...rest }) {
  return (
    <svg
      className={`icon ${className}`.trim()}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Open scissors: the app's mark and the "cut" action. */
export const Scissors = (p) => (
  <Icon {...p}>
    <circle cx="6" cy="6.5" r="2.75" />
    <circle cx="6" cy="17.5" r="2.75" />
    <path d="M8.3 8.1 20 17.2M8.3 15.9 20 6.8" />
  </Icon>
);

/** A sheet of paper with an arrow coming in: add photos. */
export const AddSheet = (p) => (
  <Icon {...p}>
    <path d="M13.5 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8.5z" />
    <path d="M13.5 3v5.5H19M12 17.5v-6M9.25 14.25 12 11.5l2.75 2.75" />
  </Icon>
);

export const Download = (p) => (
  <Icon {...p}>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
  </Icon>
);

/** Two overlapping sheets: copy to clipboard. */
export const Copy = (p) => (
  <Icon {...p}>
    <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="1.5" />
    <path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3" />
  </Icon>
);

/** A bundle of sheets tied up: the ZIP of every cut-out. */
export const Bundle = (p) => (
  <Icon {...p}>
    <path d="M4 8.5 12 5l8 3.5-8 3.5z" />
    <path d="M4 12.25 12 15.75l8-3.5M4 16l8 3.5 8-3.5" />
  </Icon>
);

export const Close = (p) => (
  <Icon {...p}>
    <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
  </Icon>
);

/** Sweep the bench clean. */
export const Sweep = (p) => (
  <Icon {...p}>
    <path d="M4.5 7h15M9.5 7V4.75h5V7M6.5 7l1 12.25h9L17.5 7M10.25 10.5v5.5M13.75 10.5v5.5" />
  </Icon>
);

export const Undo = (p) => (
  <Icon {...p}>
    <path d="M9 5.5 4.5 10 9 14.5" />
    <path d="M4.5 10h9.75a5 5 0 0 1 0 10H11" />
  </Icon>
);

export const Redo = (p) => (
  <Icon {...p}>
    <path d="M15 5.5 19.5 10 15 14.5" />
    <path d="M19.5 10H9.75a5 5 0 0 0 0 10H13" />
  </Icon>
);

/** Craft knife: erase leftover background. */
export const Knife = (p) => (
  <Icon {...p}>
    <path d="M14.5 4.5 19.5 9.5 9 20H4v-5z" />
    <path d="M12 7l5 5" />
  </Icon>
);

/** Glue brush: restore parts of the subject. */
export const Glue = (p) => (
  <Icon {...p}>
    <path d="M14 4.5 19.5 10l-7.25 7.25L6.75 11.75z" />
    <path d="M6.75 11.75 4 20l8.25-2.75" />
  </Icon>
);

/** Pencil-and-ruler: refine the cut by hand. */
export const Refine = (p) => (
  <Icon {...p}>
    <path d="M4 20l1.2-4.4L15.6 5.2a2.1 2.1 0 0 1 3 3L8.2 18.6z" />
    <path d="M13.8 7l3 3" />
  </Icon>
);

/** Circular arrow: run the model again. */
export const Again = (p) => (
  <Icon {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.5 4.5v4h-4" />
  </Icon>
);

export const Check = (p) => (
  <Icon {...p}>
    <path d="M5 12.5 10 17.5 19 7" />
  </Icon>
);

export const Alert = (p) => (
  <Icon {...p}>
    <path d="M12 4 21 19.5H3z" />
    <path d="M12 10v4.25M12 17h.01" />
  </Icon>
);

/** Hourglass: waiting in the queue. */
export const Waiting = (p) => (
  <Icon {...p}>
    <path d="M7 4h10M7 20h10M8 4c0 4.5 8 5.5 8 8s-8 3.5-8 8M16 4c0 4.5-8 5.5-8 8" />
  </Icon>
);

/** Shield with a tick: stays on this device. */
export const Shield = (p) => (
  <Icon {...p}>
    <path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z" />
    <path d="M8.75 12l2.25 2.25 4.25-4.5" />
  </Icon>
);

/** Two sheets offset: the "paper lift" shadow. */
export const Lift = (p) => (
  <Icon {...p}>
    <rect x="7" y="7.5" width="12.5" height="12.5" rx="1" fill="currentColor" fillOpacity="0.25" stroke="none" />
    <rect x="4.5" y="4" width="12.5" height="12.5" rx="1" />
  </Icon>
);

export const ChevronDown = (p) => (
  <Icon {...p}>
    <path d="M6.5 9.5 12 15l5.5-5.5" />
  </Icon>
);
