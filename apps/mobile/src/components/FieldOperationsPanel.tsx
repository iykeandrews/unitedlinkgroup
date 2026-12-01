import React, { useCallback, useState } from "react";
import { AppState, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { nextPaycheck, payDateLabel, PaidPayPeriod } from "../services/paySchedule";
import api from "../services/api";
export default function FieldOperationsPanel() {
  const navigation = useNavigation<any>();
  const [paidPeriods,setPaidPeriods] = useState<PaidPayPeriod[] | null>(null);
  const [failed,setFailed] = useState(false);
  const [revision,setRevision] = useState(0);
  useFocusEffect(useCallback(()=>{
    let active=true,request=0;
    const refresh=async()=>{
      const current=++request;
      try {
        const response=await api.get('/payroll/paid-periods');
        const periods=response.data;
        if(!Array.isArray(periods)||periods.some(p=>!/^\d{4}-\d{2}-\d{2}$/.test(p?.start)||!/^\d{4}-\d{2}-\d{2}$/.test(p?.end)))throw new Error('Invalid paycheck schedule');
        if(active&&current===request){setPaidPeriods(periods);setFailed(false);}
      }catch{if(active&&current===request){setPaidPeriods(null);setFailed(true);}}
    };
    void refresh();
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
    const timer=setInterval(()=>void refresh(),60000);
    return()=>{active=false;request++;subscription.remove();clearInterval(timer);};
  },[revision]));
  const pay=paidPeriods===null?null:nextPaycheck(new Date(),paidPeriods);
  return (
    <View style={{ gap: 14, marginBottom: 20 }}>
      <View
        style={{
          backgroundColor: "#101b35",
          padding: 20,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: "#263652",
        }}
      >
        <Text
          style={{
            color: "#a5b4fc",
            fontWeight: "700",
            fontSize: 12,
            letterSpacing: 1,
          }}
        >
          NEXT SCHEDULED PAYCHECK
        </Text>
        <Text
          style={{
            color: "#fff",
            fontSize: 23,
            fontWeight: "800",
            marginTop: 8,
          }}
        >
          {pay ? `On or before ${payDateLabel(pay.due)}` : failed ? 'Paycheck date unavailable' : 'Checking paycheck date…'}
        </Text>
        <Text style={{ color: "#b6c4de", marginTop: 8 }}>
          {pay ? `Work period: ${payDateLabel(pay.start)} – ${payDateLabel(pay.end)}` : 'Checking the latest paid payroll records.'}
        </Text>
        <Text style={{ color: "#94a3b8", lineHeight: 20, marginTop: 10 }}>
          Payment deadline for this work period. Your payslip confirms payment.
        </Text>
      </View>
      {failed ? <TouchableOpacity accessibilityRole="button" onPress={()=>setRevision(value=>value+1)}><Text style={{color:'#a5b4fc'}}>Retry paycheck date</Text></TouchableOpacity> : null}
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => navigation.navigate("OfficerAssessments")}
        style={{ backgroundColor: "#19243b", padding: 18, borderRadius: 16 }}
      >
        <Text style={{ color: "#e8eef9", fontSize: 16, fontWeight: "800" }}>
          Officer assessments & scores
        </Text>
        <Text style={{ color: "#b6c4de", marginTop: 6 }}>
          View feedback, coaching and site inspections →
        </Text>
      </TouchableOpacity>
    </View>
  );
}
