const router = require('express').Router();
const authenticate = require('../middleware/authenticate');
const bannerController = require('../controllers/banner.controller');

const requireOwnerOrManager = (req, res, next) => {
  if (!req.user || !['owner', 'manager'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Only salon owners or managers can manage salon offers',
    });
  }
  next();
};

router.use(authenticate, requireOwnerOrManager);

router.get('/', bannerController.getMySalonOffers);
router.post('/', bannerController.createMySalonOffer);
router.put('/:id', bannerController.updateMySalonOffer);
router.delete('/:id', bannerController.deleteMySalonOffer);

module.exports = router;
