export const ROLES = { ADMIN: 'ADMIN', PA: 'PA' }
export const USER_TYPES = ROLES

export const TOKEN_KEY = 'kmm_enquiry_token'

export const LOGIN_PATH = '/login'

export const HOME_BY_ROLE = {
  ADMIN: '/admin/dashboard',
  PA: '/pa/dashboard',
}

export const LOGIN_BY_ROLE = {
  ADMIN: LOGIN_PATH,
  PA: LOGIN_PATH,
}

export const getDashboardByUserType = (userOrType) => {
  const userType =
    typeof userOrType === 'string'
      ? userOrType
      : userOrType?.userType || userOrType?.role
  return HOME_BY_ROLE[userType] || LOGIN_PATH
}
