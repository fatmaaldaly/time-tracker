import { StyleSheet, Text, View } from "react-native";
import { APP_TIME_ZONE } from "@time-tracker/shared";

/** Placeholder until the Clock, Shifts, History and Profile tabs are built (step 4). */
export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Time Tracker</Text>
      <Text>Times are shown in {APP_TIME_ZONE}.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  title: { fontSize: 24, fontWeight: "600" },
});
