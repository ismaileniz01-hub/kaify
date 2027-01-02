import { notFound } from "next/navigation";
import { IS_CAMERA_ON } from "@/lib/form-coach/camera";
import { FormTrial } from "./FormTrial";

/** Trial of the rebuilt form check. Closed together with the camera (lib/form-coach/camera.ts). */
export default function FormTrialPage() {
  if (!IS_CAMERA_ON) notFound();
  return <FormTrial />;
}
