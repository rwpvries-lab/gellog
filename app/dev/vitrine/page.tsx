import { notFound } from "next/navigation";
import { DevVitrineHarness } from "./DevVitrineHarness";

export const metadata = { title: "Dev — vitrine cases" };

/** Dev-only harness for the two-case vitrine; the real board needs an owner session. */
export default function DevVitrinePage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <DevVitrineHarness />;
}
