import { Router } from 'express';
import { CategoryController } from '../controllers/categoryController';

const router = Router();
const categoryController = new CategoryController();

// Category CRUD routes
router.post('/', categoryController.createCategory);
router.get('/:id', categoryController.getCategory);
router.put('/:id', categoryController.updateCategory);
router.delete('/:id', categoryController.deleteCategory);

// Restaurant-specific category routes
router.get('/restaurant/:restaurantId', categoryController.getCategoriesByRestaurant);
router.put('/restaurant/:restaurantId/reorder', categoryController.reorderCategories);

export { router as categoryRoutes };