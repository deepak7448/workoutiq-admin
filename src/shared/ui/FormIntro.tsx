/* Everything between a form screen's page header and its first field (the publish error banner, draft / read-only
   notes, "Fields marked * are required.", the error summary) in one column with one gap, so every form has the same
   spacing whatever subset of these it shows. Children that render nothing take no space. */
import type { ReactNode } from 'react';

export function FormIntro({ children }: { children: ReactNode }) {
  return <div className="form-intro">{children}</div>;
}
