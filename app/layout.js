import "./globals.css";
export const metadata = {
  title: "ShipCheck — can a signed-out judge open your links?",
  description: "Pre-flight check for hackathon submissions: live URL, repo, README, video — READY or NOT READY, with evidence.",
};
export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
