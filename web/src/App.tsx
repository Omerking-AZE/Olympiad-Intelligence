import { Analytics } from "@vercel/analytics/react";
import "./App.css";
import AuthApp from "./AuthApp";

export default function App() {
  return (
    <>
      <AuthApp />
      <Analytics />
    </>
  );
}
