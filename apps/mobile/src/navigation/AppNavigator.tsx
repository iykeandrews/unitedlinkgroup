import { getAccessToken } from "../services/sessionStore";
import React from "react";
import { enableScreens } from "react-native-screens";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { ActivityIndicator, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import CompletedOnboardingScreen from "../screens/CompletedOnboardingScreen";
import InformationScreen from "../screens/InformationScreen";
import LoginScreen from "../screens/LoginScreen";
import MainTabNavigator from "./MainTabNavigator";
import AvailabilityScreen from "../screens/AvailabilityScreen";
import SettingsScreen from "../screens/SettingsScreen";
import ChatThreadScreen from "../screens/ChatThreadScreen";
import IncidentReportCreateScreen from "../screens/IncidentReportCreateScreen";
import IncidentReportHistoryScreen from "../screens/IncidentReportHistoryScreen";
import IncidentReportDetailScreen from "../screens/IncidentReportDetailScreen";
import OfficerAssessmentsScreen from '../screens/OfficerAssessmentsScreen';
import MyQueriesScreen from '../screens/MyQueriesScreen';
import { useAuth } from "../context/AuthContext";
import {
  addNotificationResponseListener,
  configureExpoNotifications,
} from "../services/push";
import {
  connectChatPresence,
  disconnectChatPresence,
} from "../services/chatPresence";
import { navigationRef, navigate } from "./NavigationService";
import { useEffect } from "react";

enableScreens(false);
const Stack = createStackNavigator();

export default function AppNavigator() {
  const { user, loading } = useAuth();
  const pendingOperations = React.useRef(false),
    signedIn = React.useRef(user);
  signedIn.current = user;
  const pendingQuery = React.useRef('');
  const pendingAssessment=React.useRef(false);
  const flushOperations = () => {
    if(pendingAssessment.current && signedIn.current && navigationRef.isReady()){pendingAssessment.current=false;navigate("OfficerAssessments");}
    if(pendingQuery.current && signedIn.current && navigationRef.isReady()) {
      const caseId=pendingQuery.current;pendingQuery.current='';navigate('MyQueries',{caseId});
    }
    if (
      pendingOperations.current &&
      signedIn.current &&
      navigationRef.isReady()
    ) {
      pendingOperations.current = false;
      navigate("Main", {
        screen: "Schedule",
        params: { screen: "TeamOperations" },
      });
    }
  };
  useEffect(() => {
    if (user && !loading) flushOperations();
  }, [user, loading]);
  console.log("AppNavigator render", { loading, hasUser: !!user });
  useEffect(() => {
    let sub: any;
    const setup = async () => {
      await configureExpoNotifications();
      sub = await addNotificationResponseListener((url?: string) => {
        const raw = String(url || "");
        if(raw.includes("/mobile/assessments")){pendingAssessment.current=true;flushOperations();return;}
        if(raw.includes('/dashboard/insights/queries')) {
          pendingQuery.current=decodeURIComponent(raw.match(/[?&]caseId=([^&]+)/)?.[1]||'');
          flushOperations();return;
        }
        const threadIdMatch = raw.match(/[?&]threadId=([^&]+)/);
        if (threadIdMatch?.[1]) {
          const threadId = decodeURIComponent(threadIdMatch[1]);
          navigate("ChatThread", { threadId });
          return;
        }
        if (raw.includes("/mobile/operations")) {
          pendingOperations.current = true;
          flushOperations();
          return;
        }
        if (raw.includes("/dashboard/time")) {
          navigate("Home");
          return;
        }
        if (raw.includes("/dashboard/communications/chats")) {
          navigate("Chat");
          return;
        }
        if (
          raw.includes("/dashboard/profile") ||
          raw.includes("qualifications")
        ) {
          navigate("Profile");
          return;
        }
        navigate("Schedule");
      });
    };
    setup();
    return () => {
      if (sub && typeof sub.remove === "function") {
        sub.remove();
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!user) {
      disconnectChatPresence();
      return;
    }

    (async () => {
      const [token, storedBusinessId] = await Promise.all([
        getAccessToken(),
        AsyncStorage.getItem("businessId"),
      ]);
      if (cancelled || !token) return;
      connectChatPresence(token, user?.businessId || storedBusinessId || "");
    })();

    return () => {
      cancelled = true;
      disconnectChatPresence();
    };
  }, [user]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#4f46e5" />
      </View>
    );
  }

  const initialRouteName = user ? "Main" : "Login";
  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={flushOperations}
      onStateChange={flushOperations}
    >
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
        initialRouteName={initialRouteName}
      >
        {user ? (
          <>
            <Stack.Screen name="Main" component={MainTabNavigator} />
            <Stack.Screen name="Availability" component={AvailabilityScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="Information" component={InformationScreen} />
            <Stack.Screen name="CompletedOnboarding" component={CompletedOnboardingScreen} />
            <Stack.Screen name="OfficerAssessments" component={OfficerAssessmentsScreen} />
            <Stack.Screen name="MyQueries" component={MyQueriesScreen} />
            <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
            <Stack.Screen
              name="IncidentReportCreate"
              component={IncidentReportCreateScreen}
            />
            <Stack.Screen
              name="IncidentReportHistory"
              component={IncidentReportHistoryScreen}
            />
            <Stack.Screen
              name="IncidentReportDetail"
              component={IncidentReportDetailScreen}
            />
          </>
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
