import { redirect } from "next/navigation";

// The home page just forwards to the dashboard; the proxy sends logged-out
// visitors on to /login.
export default function Home() {
  redirect("/dashboard");
}
