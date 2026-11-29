import { Suspense } from "react";
import { StartFlow } from "./StartFlow";

export const metadata = { title: "Begin your wedding" };

export default function StartPage() {
  return (
    <Suspense>
      <StartFlow />
    </Suspense>
  );
}
