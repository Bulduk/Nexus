import { useEffect, useRef } from "react";
import {
  ClerkProvider,
  SignIn,
  SignUp,
  Show,
  useClerk,
} from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import {
  Switch,
  Route,
  Redirect,
  useLocation,
  Router as WouterRouter,
} from "wouter";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import AppShell from "./AppShell";

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in environment");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#00FFB2",
    colorForeground: "#dae2fd",
    colorMutedForeground: "rgba(218, 226, 253, 0.65)",
    colorDanger: "#ff4d6d",
    colorBackground: "#0f1a30",
    colorInput: "#0b1326",
    colorInputForeground: "#dae2fd",
    colorNeutral: "rgba(218, 226, 253, 0.18)",
    fontFamily:
      'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, monospace',
    borderRadius: "10px",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox:
      "bg-[#0f1a30] border border-[rgba(218,226,253,0.12)] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.55)]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none !p-8",
    footer:
      "!shadow-none !border-0 !bg-transparent !rounded-none !px-8 !py-6",
    main: "gap-4",
    headerTitle: "text-[#dae2fd] text-2xl font-semibold tracking-tight",
    headerSubtitle:
      "text-[rgba(218,226,253,0.65)] text-sm tracking-wide uppercase font-mono",
    socialButtonsBlockButton:
      "!bg-[#0b1326] !border-[rgba(218,226,253,0.18)] !text-[#dae2fd] hover:!bg-[#162242] transition-colors",
    socialButtonsBlockButtonText:
      "text-[#dae2fd] font-medium tracking-wide",
    formFieldLabel:
      "text-[rgba(218,226,253,0.85)] text-xs uppercase tracking-widest font-mono",
    formFieldInput:
      "!bg-[#0b1326] !border-[rgba(218,226,253,0.18)] !text-[#dae2fd] focus:!border-[#00FFB2] focus:!ring-1 focus:!ring-[#00FFB2]",
    formButtonPrimary:
      "!bg-[#00FFB2] !text-[#0b1326] hover:!bg-[#00e6a0] !font-bold tracking-wide uppercase",
    footerAction: "text-center",
    footerActionLink:
      "text-[#00FFB2] hover:text-[#00e6a0] font-semibold underline-offset-4 hover:underline",
    footerActionText: "text-[rgba(218,226,253,0.65)] text-sm",
    dividerLine: "!bg-[rgba(218,226,253,0.18)]",
    dividerText:
      "text-[rgba(218,226,253,0.65)] text-xs uppercase tracking-widest font-mono",
    identityPreviewEditButton: "text-[#00FFB2] hover:text-[#00e6a0]",
    formFieldSuccessText: "text-[#00FFB2] text-sm",
    alert: "!bg-[#1a0f1a] !border-[#ff4d6d] !text-[#ff4d6d]",
    alertText: "text-[#ff4d6d] text-sm",
    otpCodeFieldInput:
      "!bg-[#0b1326] !border-[rgba(218,226,253,0.18)] !text-[#dae2fd]",
    formFieldRow: "gap-2",
    logoBox: "flex justify-center mb-4",
    logoImage: "h-10 w-auto",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#0b1326] px-4 py-8">
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
        fallbackRedirectUrl={`${basePath}/`}
      />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#0b1326] px-4 py-8">
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
        fallbackRedirectUrl={`${basePath}/`}
      />
    </div>
  );
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <AppShell />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Nexus OS — Trader Konsolu",
            subtitle: "Hesabınıza giriş yapın",
          },
        },
        signUp: {
          start: {
            title: "Nexus OS hesabı oluştur",
            subtitle: "7 gün ücretsiz deneme — kart gerekmez",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <Switch>
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/:rest*" component={HomeRedirect} />
        </Switch>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}
