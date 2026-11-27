import { app } from "@csk-hub/shared/core/config/app"
import { createRoot } from "react-dom/client"

// A placeholder entry, so the web image and the Vercel build have something to serve.
createRoot(document.getElementById("root") as HTMLElement).render(<h1>{app.name}</h1>)
