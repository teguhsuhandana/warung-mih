import AuthGate from "@/components/AuthGate";
import StoreWorkspace from "@/components/StoreWorkspace";
export default function App() { return <AuthGate>{(ctx) => <StoreWorkspace {...ctx} />}</AuthGate>; }