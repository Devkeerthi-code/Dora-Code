import { ForgotForm, PocketPage } from "@/components/entry";
import { T } from "@/components/site";
export const metadata = { title: "Forgot password" };
export default function Forgot() { return <PocketPage title={<T k="forgot.heading" />}><ForgotForm /></PocketPage>; }
