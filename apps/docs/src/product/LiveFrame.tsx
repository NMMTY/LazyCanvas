"use client";

import { Button } from "@once-ui-system/core";
import { type ReactNode, useState } from "react";

/** The box a live example is drawn in; can start it over. */
export function LiveFrame({ children, replay = false }: { children: ReactNode; replay?: boolean }) {
  const [run, setRun] = useState(0);
  return (
    <div className="lc-live">
      <div className="lc-live-stage" key={run}>
        {children}
      </div>
      {replay && (
        <div className="lc-live-replay">
          <Button size="s" variant="tertiary" onClick={() => setRun((n) => n + 1)}>
            ↻ Replay
          </Button>
        </div>
      )}
    </div>
  );
}
