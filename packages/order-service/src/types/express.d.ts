import { OrderService } from '../services/orderService';

declare global {
  namespace Express {
    interface Request {
      orderService?: OrderService;
    }
  }
}

export {};