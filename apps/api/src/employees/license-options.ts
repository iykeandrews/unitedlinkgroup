export function departmentLicenseOptions(departments:{id:string;name:string}[]){
 return departments.map(department=>{
  const name=department.name.trim();
  const maryland=/^(armed\s+)?security\s+guard$/i.test(name)||/\bmaryland\b|^MD\b/i.test(name);
  const dc=/special police officer|^security officer$/i.test(name);
  return {...department,jurisdiction:maryland?'Maryland':dc?'District of Columbia':'Other departments',issuingOrganization:maryland?'Maryland State Police Licensing Division':dc?'DLCP':''};
 });
}
