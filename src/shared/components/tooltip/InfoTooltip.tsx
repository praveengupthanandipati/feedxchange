import type { ReactNode } from "react";
import { InfoIcon } from "../icon";
import "./InfoTooltip.scss";

interface InfoTooltipProps {
  text: string;
  /**
   * What the tooltip is attached to. Left out: a small info icon (the usual "ⓘ"). Given: that content itself is the trigger, with no
   * icon and no help cursor (e.g. a table heading such as "D. Qty" explains itself on hover).
   */
  children?: ReactNode;
  /** False when the trigger already contains something focusable (a sort button), so the tab order has no extra stop. */
  focusable?: boolean;
}

const InfoTooltip = ({ text, children, focusable = true }: InfoTooltipProps) => {
  const plain = children !== undefined;
  return (
    <span className={`info-tooltip${plain ? " info-tooltip--plain" : ""}`} tabIndex={focusable ? 0 : undefined}>
      {plain ? children : <InfoIcon aria-hidden />}
      <span className="info-tooltip__bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
};

export default InfoTooltip;
