import "./globals.css";
export const metadata = {
  title: "ShipCheck — can a signed-out judge open your links?",
  description: "Check hackathon submission links for signed-out access and get a READY, NOT READY, or INCOMPLETE verdict with evidence.",
};
export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
