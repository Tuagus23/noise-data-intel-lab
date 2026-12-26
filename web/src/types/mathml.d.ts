import type * as React from "react";

type MathElementProps = React.HTMLAttributes<HTMLElement>;

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      math: MathElementProps & { display?: "block" | "inline" };
      mrow: MathElementProps;
      mi: MathElementProps;
      mo: MathElementProps;
      mn: MathElementProps;
      mfrac: MathElementProps;
      munderover: MathElementProps;
      msub: MathElementProps;
      msup: MathElementProps;
      msqrt: MathElementProps;
      mspace: MathElementProps & { width?: string };
    }
  }
}
