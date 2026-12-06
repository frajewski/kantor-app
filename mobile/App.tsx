import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/auth";
import { I18nProvider, useI18n } from "./src/i18n";
import { ExchangeScreen } from "./src/screens/ExchangeScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { LoginScreen, RegisterScreen } from "./src/screens/AuthScreens";
import { RateDetailScreen } from "./src/screens/RateDetailScreen";
import { RatesScreen } from "./src/screens/RatesScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { WalletScreen } from "./src/screens/WalletScreen";
import { c } from "./src/theme";
import { Loading } from "./src/ui";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const icon = (g: string) => ({ focused }: { focused: boolean }) => <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.55 }}>{g}</Text>;

function Tabs() {
  const { t } = useI18n();
  return (
    <Tab.Navigator screenOptions={{ tabBarActiveTintColor: c.primary, headerTitleStyle: { color: c.primary }, headerShadowVisible: false }}>
      <Tab.Screen name="Rates" component={RatesScreen} options={{ title: t("tabRates"), tabBarIcon: icon("📈") }} />
      <Tab.Screen name="Wallet" component={WalletScreen} options={{ title: t("tabWallet"), tabBarIcon: icon("💼") }} />
      <Tab.Screen name="Exchange" component={ExchangeScreen} options={{ title: t("tabExchange"), tabBarIcon: icon("🔁") }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ title: t("tabHistory"), tabBarIcon: icon("🕘") }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: t("tabSettings"), tabBarIcon: icon("⚙️") }} />
    </Tab.Navigator>
  );
}

function Root() {
  const { user, ready } = useAuth(); const { t } = useI18n();
  if (!ready) return <Loading />;
  return (
    <NavigationContainer>
      <Stack.Navigator>
        {user ? (
          <>
            <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
            <Stack.Screen name="RateDetail" component={RateDetailScreen} options={({ route }: any) => ({ title: `${route.params?.code} · ${route.params?.name}` })} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ title: t("login") }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ title: t("register") }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <Root />
          <StatusBar style="dark" />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
