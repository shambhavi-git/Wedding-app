import { SiteLook } from "@/components/site/LookChooser";

/**
 * Runs before the first paint so a returning visitor who chose Blossom never
 * sees a flash of the royal look. (Kept here, not in a client module, so the
 * server can inline it.) The founder page always stays royal.
 */
const LOOK_BOOT = `try{if(!location.pathname.startsWith("/founder")&&localStorage.getItem("jh:look")==="blossom"){var s=document.currentScript;s&&s.parentElement&&(s.parentElement.dataset.theme="blossom")}}catch(e){}`;

/** The public website: landing, sign-in and sign-up, in the visitor's chosen look. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div id="jh-site" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: LOOK_BOOT }} />
      {children}
      <SiteLook />
    </div>
  );
}
