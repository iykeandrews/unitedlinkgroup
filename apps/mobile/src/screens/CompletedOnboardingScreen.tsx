import React, {useCallback,useState} from "react";
import {ActivityIndicator,Alert,RefreshControl,ScrollView,Text,TouchableOpacity,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {useFocusEffect} from "@react-navigation/native";
import api from "../services/api";
import {shareMobileFile} from "../services/mobileFiles";
type Packet={id:string;packet:string;submittedAt:string};
export default function CompletedOnboardingScreen({navigation}:any){
 const [items,setItems]=useState<Packet[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState<string|null>(null),[refresh,setRefresh]=useState(0);
 useFocusEffect(useCallback(()=>{let active=true;setLoading(true);setError('');api.get('/onboarding/my-completed').then(res=>{if(active)setItems(res.data||[]);}).catch(()=>{if(active)setError('Unable to load your completed forms. Pull down to retry.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[refresh]));
 const open=async(item:Packet)=>{if(busy)return;setBusy(item.id);try{await shareMobileFile(`/onboarding/my-completed/${item.id}/pdf`,`completed-onboarding-${item.id}.pdf`,true);}catch{Alert.alert('Completed onboarding','Unable to open your completed PDF. Please retry.');}finally{setBusy(null);}};
 return <SafeAreaView style={{flex:1,backgroundColor:'#050816'}}><ScrollView contentContainerStyle={{padding:24,gap:18}} refreshControl={<RefreshControl refreshing={loading} onRefresh={()=>setRefresh(x=>x+1)} tintColor="#A5B4FC"/>}>
 <TouchableOpacity onPress={()=>navigation.goBack()} accessibilityRole="button"><Text style={{color:'#A5B4FC'}}>‹ Back</Text></TouchableOpacity>
 <Text style={{color:'white',fontSize:25,fontWeight:'800'}}>Completed onboarding forms</Text>
 <Text style={{color:'#CBD5E1',lineHeight:23}}>Your submitted employment packet, including your answers and signature. View, save or share your PDF even after your invitation expires.</Text>
 {loading&&<ActivityIndicator color="#A5B4FC"/>}{!!error&&<Text accessibilityRole="alert" style={{color:'#FDA4AF'}}>{error}</Text>}
 {!loading&&!error&&!items.length&&<Text style={{color:'#CBD5E1'}}>Your completed packet will appear here after you submit it.</Text>}
 {items.map(item=><View key={item.id} style={{backgroundColor:'#111B30',padding:20,borderRadius:16,gap:12}}><Text style={{color:'white',fontSize:18,fontWeight:'700'}}>{item.packet}</Text><Text style={{color:'#CBD5E1'}}>Submitted {new Date(item.submittedAt).toLocaleDateString('en-US',{timeZone:'America/New_York'})}</Text><TouchableOpacity accessibilityRole="button" disabled={busy!==null} onPress={()=>open(item)} style={{backgroundColor:'#4F46E5',padding:16,borderRadius:10,opacity:busy!==null?0.6:1}}><Text style={{color:'white',fontWeight:'700'}}>{busy===item.id?'Opening…':'View / save completed PDF'}</Text></TouchableOpacity></View>)}
 </ScrollView></SafeAreaView>;
}
