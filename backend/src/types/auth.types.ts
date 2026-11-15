export interface AuthenticatedUser {
  id: number;
  email: string;
  name: string;
  role: 'passenger' | 'staff' | 'admin';
  staffTitle?: 'driver' | 'conductor' | null;
  operatorId?: number | null;
  operatorName?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
