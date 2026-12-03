import { portalLoginUrl } from './portalAccess';
import React, { useEffect, useState } from "react";
import { PushProvider, usePush } from "./Push";
import { pushDestination } from "./pushDestination";
import { acknowledgePush } from "./pushRuntime";
import { NotificationSettings } from "./screens/NotificationSettings";
import { CircleScreen } from "./screens/CustomerWorkspace";
import { VendorQuote } from "./screens/VendorQuote";
import { CustomerBookingScreen } from "./screens/CustomerBooking";
import { StatusBar, Pressable, Text, View, KeyboardAvoidingView, Platform, Linking } from "react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { Inter_800ExtraBold } from "@expo-google-fonts/inter/800ExtraBold";
import { LogoWord } from "./BrandLogo";
import { GrowthThemeBoundary, ThemeProvider, VendorThemeBoundary, useTheme } from "./Theme";
import { useWebBrandHead } from "./useWebBrandHead";
import brand from "./brand.generated.json";
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "./auth/Session";
import { LandingScreen } from "./screens/Landing";
import { PlanningIntentProvider, usePlanningIntent } from "./PlanningIntent";
import { AuthScreen } from "./screens/Auth";
import {
  CustomerHome,
  EventsScreen,
  NewEvent,
  EventScreen,
  EventSection,
  RequirementScreen,
  ServiceScreen,
  CompareScreen,
} from "./screens/Customer";
import { EditEvent } from "./screens/EditEvent";
import { AuraHistoryScreen } from "./screens/AuraHistory";
import { ChatScreen, UpdatesScreen } from "./screens/Conversations";
import { DashboardBottomBar } from './DashboardBottomBar';
import { dashboardTabs, type NavState } from './dashboardNavigation';
import { VendorOffers, CheckoutScreen } from "./screens/Checkout";
import {
  VendorHome,
  VendorWork,
  VendorModule,
  VendorForm,
  VendorBooking,
} from "./screens/Vendor";
import { VendorCalendar } from "./screens/VendorCalendar";
import { VendorFinancial } from "./screens/VendorFinancial";
import { VendorAgreements } from './screens/VendorAgreements';
import { VendorLaunchpad } from './screens/VendorLaunchpad';
import { VendorCampaign, VendorCampaigns } from './screens/VendorCampaigns';
import { VendorAudience } from './screens/VendorAudience';
import { VendorSearch, VendorReadiness } from './screens/VendorCommandCenter';
import { VendorExternalBookings } from './screens/VendorExternalBookings';
import { VendorSetup } from "./screens/VendorSetup";
import { VendorAcademy, VendorLesson, VendorMeetings, VendorSocialLinks } from './screens/VendorGrowth';
import {
  AdminHome,
  AdminModule,
  AdminRecord,
  AdminForm,
  AdminKyc,
  AdminNotifications,
  GrowthNotice,
} from "./screens/Admin";
import { AdminEntity } from "./screens/AdminEntity";
import { AdminAccess, AdminFinance } from "./screens/AdminActions";
import { AdminAcademy, AdminLesson, AdminMeeting, AdminMeetings } from './screens/AdminGrowth';
import { GrowthMenu } from './screens/GrowthMenu';
import { GrowthLead, GrowthLeads } from './screens/RevenueCrm';
import { GrowthProspect, GrowthProspects } from './screens/GrowthProspects';
import { GrowthRisk, GrowthRiskDetails } from './screens/GrowthRisk';
import { GrowthApprovals } from './screens/GrowthApprovals';
import { GrowthMarket } from './screens/GrowthMarket';
import { GrowthContent } from './screens/GrowthContent';
import { GrowthHeader } from './GrowthDesign';
import { AccountScreen, ProfileScreen, LibraryScreen } from "./screens/Account";
import { LegalNoticeScreen } from "./screens/LegalNotice";
import { ExperienceScreen } from "./screens/ExperiencePage";
import { VENDOR_QR_ENABLED } from "../../server/src/common/vendorQrRelease.js";
import { TestAuthScreen } from "./screens/TestAuth";
import { TEST_AUTH_ENABLED } from "./testAuth";
import { Button, ErrorNotice, Icon, Page, Txt, usePalette } from "./ui";

const mobileLinking = {
  prefixes: ["starvnt://", "https://customer.star20.com", "https://vendor.star20.com"],
  config: {
    screens: {
      ...(VENDOR_QR_ENABLED ? { Experience: "experience/:token" } : {}),
    },
  },
};

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
void SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemeToggle() {
  const { mode, toggle, locked } = useTheme();
  const c = usePalette();
  if (locked) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        mode === "dark" ? "Switch to light mode" : "Switch to dark mode"
      }
      onPress={toggle}
      style={{
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon
        name={mode === "dark" ? "sunny-outline" : "moon-outline"}
        color={c.muted}
        size={20}
      />
    </Pressable>
  );
}
function MainTabs() {
  const { user, activeDomain, admin: staff, can } = useSession();
  const { prompt } = usePlanningIntent();
  const c = usePalette();
  const admin = activeDomain === "admin",
    vendor = user?.accountType === "VENDOR";
  const workspace = admin ? 'admin' : vendor ? 'vendor' : 'customer';
  const components: Record<string, any> = {
    Overview: admin ? AdminHome : vendor ? VendorHome : CustomerHome,
    CoreUpdates: AdminNotifications, Work: VendorWork, Events: EventsScreen,
    GrowthLeads,
    AuraTab: ChatScreen, Updates: UpdatesScreen, Me: AccountScreen,
    VendorLeads: VendorLeadsTab, VendorQuotes: VendorQuotesTab,
  };
  const tabs = dashboardTabs(workspace, can('leads.read'));
  return (
    <Tabs.Navigator
      tabBar={() => null}
      initialRouteName={prompt && !admin && !vendor ? "AuraTab" : "Overview"}
      screenOptions={admin ? {
        header: ({ navigation }) => <GrowthHeader navigation={navigation} name={staff?.fullName} />,
      } : {
        headerTitle: () => <LogoWord compact />,
        headerRight: () => <ThemeToggle />,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.ink,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          fontFamily: "Inter_600SemiBold",
        },
      }}
    >
      {tabs.map(({ name, title }) => (
        <Tabs.Screen
          key={name}
          name={name}
          component={components[name]}
          options={{
            title,
            ...(name === 'AuraTab' ? {
              headerShown: false,
              tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line },
              tabBarActiveTintColor: c.accent,
              tabBarInactiveTintColor: c.muted,
            } : {}),
          }}
        />
      ))}
      {vendor && !admin && <>
        <Tabs.Screen name="Updates" component={UpdatesScreen} options={{ title: 'Messages & updates' }} />
        <Tabs.Screen name="Me" component={AccountScreen} options={{ title: 'Account' }} />
      </>}
    </Tabs.Navigator>
  );
}
function VendorLeadsTab({ navigation }: any) {
  return <VendorModule navigation={navigation} route={{ params: { module: 'enquiries' } }} />;
}
function VendorQuotesTab({ navigation }: any) {
  return <VendorModule navigation={navigation} route={{ params: { module: 'quotes' } }} />;
}
const pushNavigation = createNavigationContainerRef<any>();
function Navigation() {
  const s = useSession();
  const c = usePalette();
  const push = usePush();
  const [navigationReady, setNavigationReady] = useState(false);
  const [navigationState, setNavigationState] = useState<NavState>();
  useEffect(() => {
    const data = push.pending;
    if (!data || !s.ready || s.error || !navigationReady) return;
    const domain = data.domain;
    if (domain !== "admin" && domain !== "external") {
      push.consumed();
      return;
    }
    const owner = domain === "admin" ? s.admin : s.user;
    if (!owner) {
      // Keep the tap and send the user through the correct domain's real sign-in.
      if (s.activeDomain !== domain) {
        s.setActiveDomain(domain);
        return;
      }
      const timer = setTimeout(() => {
        if (pushNavigation.isReady())
          pushNavigation.navigate("Auth", {
            mode: "login",
            accountType: data.surface === "VENDOR" ? "VENDOR" : "CUSTOMER",
          });
      }, 0);
      return () => clearTimeout(timer);
    }
    const target = pushDestination(data, owner, domain, s.can);
    if (!target) {
      push.consumed();
      return;
    }
    if (s.activeDomain !== domain) {
      s.setActiveDomain(domain);
      return;
    }
    const timer = setTimeout(() => {
      if (pushNavigation.isReady()) {
        pushNavigation.navigate(target.screen, target.params);
        void acknowledgePush(data).catch(() => {});
        push.consumed();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [
    push.pending,
    s.ready,
    s.error,
    s.activeDomain,
    s.user,
    s.admin,
    navigationReady,
  ]);
  if (!s.ready)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Page title="STARVNT" loading />
      </SafeAreaView>
    );
  if (s.error)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Page title={s.portalMismatch ? 'Use your account dashboard' : 'Let’s reconnect'} error={s.portalMismatch ? undefined : s.error} subtitle={s.portalMismatch ? s.error : undefined} refresh={s.restore}>
          {s.portalMismatch && <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(portalLoginUrl(s.portalMismatch!.accountType)); }}><Text style={{ color: c.ink, textDecorationLine: 'underline', padding: 16 }}>Go to {s.portalMismatch.accountType === 'VENDOR' ? 'vendor' : 'customer'} dashboard login</Text></Pressable>}
        </Page>
      </SafeAreaView>
    );
  const identity = s.activeDomain === "admin" ? s.admin : s.user;
  const theme = {
    ...(c.dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(c.dark ? DarkTheme.colors : DefaultTheme.colors),
      background: c.bg,
      card: c.card,
      text: c.ink,
      primary: c.accent,
      border: c.line,
    },
    fonts: {
      regular: { fontFamily: "Inter_400Regular", fontWeight: "400" as const },
      medium: { fontFamily: "Inter_600SemiBold", fontWeight: "600" as const },
      bold: { fontFamily: "Inter_700Bold", fontWeight: "700" as const },
      heavy: { fontFamily: "Inter_800ExtraBold", fontWeight: "800" as const },
    },
  };
  return (
    <NavigationContainer
      key={identity ? `${s.activeDomain}-${identity.id || identity._id}-${s.user?.accountType || ""}` : "guest"}
      ref={pushNavigation}
      linking={mobileLinking}
      onReady={() => { setNavigationReady(true); setNavigationState(pushNavigation.getRootState()); }}
      onStateChange={state => setNavigationState(state)}
      theme={theme}
      documentTitle={{ formatter: () => brand.title }}
    >
      <StatusBar barStyle={s.activeDomain === 'admin' || c.dark ? "light-content" : "dark-content"} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'android' ? 'height' : undefined}>
      <View style={{ flex: 1 }}>
      <Stack.Navigator
        screenOptions={({ route }) => ({
          statusBarStyle: s.activeDomain === 'admin' || c.dark ? 'light' : 'dark',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.ink,
          headerBackButtonDisplayMode: "minimal",
          headerTitleStyle: { fontFamily: "Inter_700Bold" },
          headerRight: () => <ThemeToggle />,
          contentStyle: { backgroundColor: c.bg },
          ...(s.activeDomain === 'admin' && route.name !== 'Main' && {
            header: ({ navigation }) => <GrowthHeader navigation={navigation} name={s.admin?.fullName} back />,
          }),
        })}
      >
        {!identity ? (
          <>
            <Stack.Screen
              name="Landing"
              component={LandingScreen}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="Auth"
              component={AuthScreen}
              options={{ headerShown: false, statusBarStyle: 'light' }}
            />
            <Stack.Screen name="LegalNotice" component={LegalNoticeScreen} options={{ title: 'Legal information' }} />
            {VENDOR_QR_ENABLED && <Stack.Screen name="Experience" component={ExperienceScreen} options={{ title: 'Event Experience' }} />}
            {TEST_AUTH_ENABLED && (
              <Stack.Screen
                name="TestAuth"
                component={TestAuthScreen}
                options={{ headerShown: false }}
              />
            )}
          </>
        ) : (
          <>
            <Stack.Screen
              name="Main"
              component={MainTabs}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="NewEvent"
              component={NewEvent}
              options={{ title: "New event" }}
            />
            <Stack.Screen
              name="Event"
              component={EventScreen}
              options={{ title: "Event workspace" }}
            />
            <Stack.Screen
              name="EditEvent"
              component={EditEvent}
              options={{ title: "Event details" }}
            />
            <Stack.Screen
              name="EventSection"
              component={EventSection}
              options={({ route }: any) => ({
                title: route.params.title || "Your event",
              })}
            />
            <Stack.Screen
              name="Requirement"
              component={RequirementScreen}
              options={{ title: "Service details" }}
            />
            <Stack.Screen
              name="Service"
              component={ServiceScreen}
              options={{ title: "Meet your vendor" }}
            />
            <Stack.Screen
              name="Compare"
              component={CompareScreen}
              options={{ title: "Compare" }}
            />
            <Stack.Screen
              name="AuraHistory"
              component={AuraHistoryScreen}
              options={{ title: "Aura+ conversations" }}
            />
            <Stack.Screen
              name="Chat"
              component={ChatScreen}
              options={({ route }) => ({ title: 'Conversation', headerShown: ['thread', 'circle'].includes((route.params as any)?.kind) })}
            />
            <Stack.Screen
              name="Circle"
              component={CircleScreen}
              options={{ title: "Event Circle" }}
            />
            <Stack.Screen
              name="CustomerBooking"
              component={CustomerBookingScreen}
              options={{ title: "Completion evidence" }}
            />
            <Stack.Screen
              name="VendorOffers"
              component={VendorOffers}
              options={{ title: "Vendor offers" }}
            />
            <Stack.Screen
              name="Checkout"
              component={CheckoutScreen}
              options={{ title: "Payment" }}
            />
            <Stack.Screen
              name="VendorModule"
              component={VendorModule}
              options={{ title: "Vendor OS" }}
            />
            <Stack.Screen
              name="VendorForm"
              component={VendorForm}
              options={{ title: "Your business" }}
            />
            <Stack.Screen
              name="VendorQuote"
              component={VendorQuote}
              options={{ title: "Quote details" }}
            />
            <Stack.Screen
              name="VendorBooking"
              component={VendorBooking}
              options={{ title: "Booking workspace" }}
            />
            <Stack.Screen
              name="VendorCalendar"
              component={VendorCalendar}
              options={{ title: "Calendar" }}
            />
            <Stack.Screen
              name="VendorFinancial"
              component={VendorFinancial}
              options={{ title: "Financial onboarding" }}
            />
            <Stack.Screen
              name="VendorSetup"
              component={VendorSetup}
              options={{ title: "Business setup" }}
            />
            <Stack.Screen name="VendorAcademy" component={VendorAcademy} options={{ title: 'Partner Academy' }} />
            <Stack.Screen name="VendorAgreements" component={VendorAgreements} options={{ title: 'Agreements' }} />
            <Stack.Screen name="VendorLaunchpad" component={VendorLaunchpad} options={{ title: 'Partner Launchpad' }} />
            {s.activeDomain === 'external' && s.user?.accountType === 'VENDOR' && <>
              <Stack.Screen name="VendorCampaigns" component={VendorCampaigns} options={{ title: 'Campaign Management' }} />
              <Stack.Screen name="VendorCampaign" component={VendorCampaign} options={{ title: 'Campaign details' }} />
              <Stack.Screen name="VendorAudience" component={VendorAudience} options={{ title: 'Audience Management' }} />
              <Stack.Screen name="VendorAudienceMember" component={VendorAudience} options={{ title: 'Audience Details' }} />
            </>}
            <Stack.Screen name="VendorSearch" component={VendorSearch} options={{ title: 'Search Vendor OS' }} />
            <Stack.Screen name="VendorReadiness" component={VendorReadiness} options={{ title: 'Business readiness' }} />
            <Stack.Screen name="VendorExternalBookings" component={VendorExternalBookings} options={{ title: 'External bookings' }} />
            <Stack.Screen name="VendorLesson" component={VendorLesson} options={{ title: 'Academy lesson' }} />
            <Stack.Screen name="VendorMeetings" component={VendorMeetings} options={{ title: 'Growth Meetings' }} />
            <Stack.Screen name="VendorSocialLinks" component={VendorSocialLinks} options={{ title: 'Social Media Links' }} />
            <Stack.Screen name="AdminAcademy" component={AdminAcademy} options={{ title: 'Partner Academy' }} />
            <Stack.Screen name="AdminLesson" component={AdminLesson} options={{ title: 'Academy lesson' }} />
            <Stack.Screen name="AdminMeetings" component={AdminMeetings} options={{ title: 'Growth Meetings' }} />
            <Stack.Screen name="AdminMeeting" component={AdminMeeting} options={{ title: 'Growth Meeting' }} />
            {s.activeDomain === 'admin' && <>
              <Stack.Screen name="GrowthMenu" component={GrowthMenu} options={{ title: 'Growth OS menu' }} />
              <Stack.Screen name="GrowthLead" component={GrowthLead} options={{ title: 'Lead details' }} />
              <Stack.Screen name="GrowthNotice" component={GrowthNotice} options={{ title: 'Notification details' }} />
              <Stack.Screen name="GrowthProspects" component={GrowthProspects} options={{ title: 'Acquisition' }} />
              <Stack.Screen name="GrowthProspect" component={GrowthProspect} options={{ title: 'Prospect details' }} />
              <Stack.Screen name="GrowthRisk" component={GrowthRisk} options={{ title: 'Risk Management' }} />
              <Stack.Screen name="GrowthRiskDetails" component={GrowthRiskDetails} options={{ title: 'Risk & Alert Details' }} />
              <Stack.Screen name="GrowthApprovals" component={GrowthApprovals} options={{ title: 'Growth Approval Centre' }} />
              <Stack.Screen name="GrowthMarket" component={GrowthMarket} options={{ title: 'Market & Location Intelligence' }} />
              <Stack.Screen name="GrowthMarketLocation" component={GrowthMarket} options={{ title: 'Location & Growth Details' }} />
              <Stack.Screen name="GrowthContentCalendar" component={GrowthContent} options={{ title: 'Marketing Content Calendar' }} />
              <Stack.Screen name="GrowthContentPost" component={GrowthContent} options={{ title: 'Content Details' }} />
            </>}
            <Stack.Screen
              name="AdminModule"
              component={AdminModule}
              options={{ title: "STARVNT Core" }}
            />
            <Stack.Screen
              name="AdminRecord"
              component={AdminRecord}
              options={{ title: "Record details" }}
            />
            <Stack.Screen
              name="AdminForm"
              component={AdminForm}
              options={{ title: "Edit record" }}
            />
            <Stack.Screen
              name="AdminEntity"
              component={AdminEntity}
              options={{ title: "Manage account" }}
            />
            <Stack.Screen
              name="AdminAccess"
              component={AdminAccess}
              options={{ title: "Staff access" }}
            />
            <Stack.Screen
              name="AdminFinance"
              component={AdminFinance}
              options={{ title: "Core action" }}
            />
            <Stack.Screen
              name="AdminKyc"
              component={AdminKyc}
              options={{ title: "Verification" }}
            />
            <Stack.Screen
              name="Profile"
              component={ProfileScreen}
              options={{ title: "Profile" }}
            />
            <Stack.Screen
              name="NotificationSettings"
              component={NotificationSettings}
              options={{ title: "Notifications" }}
            />
            <Stack.Screen
              name="Library"
              component={LibraryScreen}
              options={{ title: "Your library" }}
            />
            {VENDOR_QR_ENABLED && <Stack.Screen
              name="Experience"
              component={ExperienceScreen}
              options={{ title: "Event Experience" }}
            />}
            {TEST_AUTH_ENABLED && (
              <Stack.Screen
                name="TestAuth"
                component={TestAuthScreen}
                options={{ headerShown: false }}
              />
            )}
          </>
        )}
      </Stack.Navigator>
      </View>
      {!!identity && <DashboardBottomBar workspace={s.activeDomain === 'admin' ? 'admin' : s.user?.accountType === 'VENDOR' ? 'vendor' : 'customer'} state={navigationState} navigation={pushNavigation} />}
      </KeyboardAvoidingView>
    </NavigationContainer>
  );
}
class ErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <SafeAreaView style={{ flex: 1 }}>
        <Page title="Something interrupted your visit">
          <Txt>Your account data is saved on STARVNT.</Txt>
          <Button
            title="Try again"
            onPress={() => this.setState({ error: false })}
          />
        </Page>
      </SafeAreaView>
    ) : (
      this.props.children
    );
  }
}
function ProductTheme({ children }: React.PropsWithChildren) {
  const session = useSession();
  return <VendorThemeBoundary enabled={session.activeDomain !== 'admin' && session.user?.accountType === 'VENDOR'}>
    <GrowthThemeBoundary enabled={session.activeDomain === 'admin'}>{children}</GrowthThemeBoundary>
  </VendorThemeBoundary>;
}
export default function App() {
  useWebBrandHead();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  useEffect(() => {
    if (fontsLoaded || fontError) void SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);
  if (!fontsLoaded && !fontError) return null;
  if (fontError)
    return (
      <SafeAreaProvider>
        <SafeAreaView>
          <Text>The app could not load its fonts. Please restart STARVNT.</Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <SessionProvider>
            <PushProvider>
              <PlanningIntentProvider>
                <ProductTheme><Navigation /></ProductTheme>
              </PlanningIntentProvider>
            </PushProvider>
          </SessionProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
