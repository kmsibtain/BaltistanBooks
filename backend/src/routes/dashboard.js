const express = require('express');
const router = express.Router();
const {
  getDashboardMetrics,
  getSalesTrend,
  getCashFlow,
  getAPAging,
  getTopCreditors,
  getPaymentCompliance,
  getCreditorObligations,
  getInventoryTurnover,
  getStockToSales,
  getVendorScorecard,
  getInventoryForecast,
} = require('../controllers/dashboardController');

router.get('/', getDashboardMetrics);
router.get('/sales-trend', getSalesTrend);
router.get('/cash-flow', getCashFlow);
router.get('/ap-aging', getAPAging);
router.get('/top-creditors', getTopCreditors);
router.get('/payment-compliance', getPaymentCompliance);
router.get('/creditor-obligations', getCreditorObligations);
router.get('/inventory-turnover', getInventoryTurnover);
router.get('/stock-to-sales', getStockToSales);
router.get('/vendor-scorecard', getVendorScorecard);
router.get('/inventory-forecast', getInventoryForecast);

module.exports = router;