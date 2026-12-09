type AccountRole={role?:string;isSuperAdmin?:boolean};

export function canManageAdministratorAccounts(user:AccountRole|null|undefined):boolean{
  return user?.role==='admin'&&user.isSuperAdmin===true;
}

export function accountRoleLabel(user:AccountRole):string{
  if(canManageAdministratorAccounts(user))return 'Super Admin';
  return user.role==='admin'?'Administrator':user.role==='wali_kelas'?'Wali kelas':'Guru';
}
