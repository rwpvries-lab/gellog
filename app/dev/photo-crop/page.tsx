import { notFound } from "next/navigation";
import { DevPhotoCropHarness } from "./DevPhotoCropHarness";

export const metadata = { title: "Dev — photo crop" };

/** Dev-only harness for PhotoCropper; the log flow behind it needs auth. */
export default function DevPhotoCropPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <DevPhotoCropHarness />;
}
