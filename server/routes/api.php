<?php

use App\Http\Controllers\Api\AddressController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\LogController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProductReviewController;
use App\Http\Controllers\Api\RiderController;
use App\Http\Controllers\Api\FarmController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\RiderOrderController;
use App\Http\Controllers\Api\AdminShareController;
use App\Http\Controllers\Api\SettingController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['status' => 'ok', 'message' => 'PoultryLink API is running']));
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);
Route::post('/rider/register', [AuthController::class, 'riderRegister']);
Route::post('/rider/login', [AuthController::class, 'login']);
Route::post('/auth/google', [AuthController::class, 'googleLogin']);
Route::get('/auth/google/redirect', [AuthController::class, 'googleRedirect']);
Route::get('/auth/google/callback', [AuthController::class, 'googleCallback'])->name('google.callback');
Route::post('/auth/google/register', [AuthController::class, 'googleRegister']);
Route::post('/auth/google/rider-register', [AuthController::class, 'googleRiderRegister']);
Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
Route::post('/reset-password', [AuthController::class, 'resetPassword']);

Route::get('/products', [ProductController::class, 'index']);
Route::get('/products/{id}', [ProductController::class, 'show']);
Route::get('/products/{id}/reviews', [ProductReviewController::class, 'index']);
Route::get('/shops', [FarmController::class, 'getShops']);
Route::get('/shops/nearby', [FarmController::class, 'getNearbyShops']);
Route::get('/stores/nearby', [FarmController::class, 'getNearbyShops']);
Route::get('/farms', [FarmController::class, 'getShops']);
Route::get('/farms/nearby', [FarmController::class, 'getNearbyShops']);
Route::get('/system/status', [SettingController::class, 'status']);
Route::get('/unauthorized', fn () => response()->json(['message' => 'Unauthenticated.'], 401))->name('login');

Route::middleware(['auth:sanctum'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'profile']);
    Route::put('/user', [AuthController::class, 'updateProfile']);
    Route::post('/logs', [LogController::class, 'store']);

    // Customer Routes
    Route::middleware([\App\Http\Middleware\RoleMiddleware::class . ':customer'])->group(function () {
        Route::get('/orders', [OrderController::class, 'index']);
        Route::get('/orders/{id}', [OrderController::class, 'show']);
        Route::post('/orders', [OrderController::class, 'store']);

        Route::get('/addresses', [AddressController::class, 'index']);
        Route::post('/addresses', [AddressController::class, 'store']);
        Route::put('/addresses/{id}', [AddressController::class, 'update']);
        Route::delete('/addresses/{id}', [AddressController::class, 'destroy']);
        Route::post('/addresses/{id}/default', [AddressController::class, 'setDefault']);

        Route::get('/farms/{id}', [FarmController::class, 'getFarmDetails']);
        Route::post('/farms/{id}/favorite', [FarmController::class, 'toggleFavorite']);
        Route::get('/customer/favorites', [FarmController::class, 'getFavorites']);

        Route::put('/orders/{id}/cancel', [OrderController::class, 'customerCancel']);
        Route::put('/orders/{id}/receive', [OrderController::class, 'customerReceive']);

        Route::post('/products/{id}/reviews', [ProductReviewController::class, 'store']);
    });

    // Seller & Reseller Routes
    Route::middleware([\App\Http\Middleware\RoleMiddleware::class . ':seller,reseller'])->group(function () {
        Route::get('/seller/orders', [OrderController::class, 'sellerIndex']);
        Route::get('/seller/orders/{id}', [OrderController::class, 'sellerShow']);
        Route::put('/seller/orders/{id}/status', [OrderController::class, 'updateStatus']);
        Route::put('/seller/orders/{id}/weigh', [OrderController::class, 'weighOrder']);
        Route::put('/seller/orders/{id}/assign-rider', [OrderController::class, 'assignRider']);

        Route::get('/seller/riders', [RiderController::class, 'index']);
        Route::post('/seller/riders', [RiderController::class, 'store']);
        Route::post('/seller/riders/{id}', [RiderController::class, 'update']);
        Route::put('/seller/riders/{id}', [RiderController::class, 'update']);
        Route::delete('/seller/riders/{id}', [RiderController::class, 'destroy']);

        Route::get('/seller/products', [ProductController::class, 'sellerIndex']);
        Route::post('/seller/products', [ProductController::class, 'store']);
        Route::put('/seller/products/{id}', [ProductController::class, 'update']);
        Route::delete('/seller/products/{id}', [ProductController::class, 'destroy']);

        // Seller Farm Shop Details
        Route::get('/seller/farm', [FarmController::class, 'show']);
        Route::post('/seller/farm', [FarmController::class, 'update']);
        Route::get('/seller/sales-report', [OrderController::class, 'salesReport']);
        Route::get('/seller/dashboard-stats', [OrderController::class, 'dashboardStats']);
    });

    // Rider Routes
    Route::middleware([\App\Http\Middleware\RoleMiddleware::class . ':rider'])->group(function () {
        Route::get('/rider/application', [RiderController::class, 'getApplication']);
        Route::post('/rider/application', [RiderController::class, 'updateApplication']);
        Route::get('/rider/orders', [RiderOrderController::class, 'index']);
        Route::get('/rider/available-orders', [RiderOrderController::class, 'availableOrders']);
        Route::post('/rider/orders/{id}/claim', [RiderOrderController::class, 'claimOrder']);
        Route::get('/rider/orders/{id}', [RiderOrderController::class, 'show']);
        Route::put('/rider/orders/{id}/status', [RiderOrderController::class, 'updateStatus']);
    });

    // Admin Routes
    Route::middleware([\App\Http\Middleware\RoleMiddleware::class . ':admin'])->group(function () {
        Route::get('/admin/dashboard-stats', [UserController::class, 'getDashboardStats']);
        Route::get('/admin/recent-activity', [UserController::class, 'getRecentActivity']);
        Route::get('/admin/users', [UserController::class, 'index']);
        Route::get('/admin/users/{id}', [UserController::class, 'show']);
        Route::post('/admin/users', [UserController::class, 'store']);
        Route::put('/admin/users/{id}', [UserController::class, 'update']);
        Route::delete('/admin/users/{id}', [UserController::class, 'destroy']);
        Route::get('/admin/logs', [LogController::class, 'index']);
        Route::get('/admin/reports/summary', [UserController::class, 'getReportsSummary']);
        Route::get('/admin/products', [UserController::class, 'getAdminProducts']);
        Route::put('/admin/products/{id}/toggle-flag', [UserController::class, 'toggleProductFlag']);
        Route::get('/admin/market/sellers', [UserController::class, 'getMarketSellers']);

        // Permit Verification Routes
        Route::get('/admin/permits', [UserController::class, 'getPermits']);
        Route::put('/admin/permits/{id}/approve', [UserController::class, 'approvePermit']);
        Route::put('/admin/permits/{id}/reject', [UserController::class, 'rejectPermit']);
        Route::put('/admin/permits/{id}/request-revision', [UserController::class, 'requestRevisionPermit']);
        Route::put('/admin/permits/{id}/suspend', [UserController::class, 'suspendSeller']);
        Route::put('/admin/permits/{id}/under-review', [UserController::class, 'underReviewPermit']);
        Route::put('/admin/permits/{id}/dates', [UserController::class, 'updatePermitDates']);

        // Rider Application Approval Routes
        Route::get('/admin/rider-applications', [UserController::class, 'getRiderApplications']);
        Route::put('/admin/rider-applications/{id}/approve', [UserController::class, 'approveRiderApplication']);
        Route::put('/admin/rider-applications/{id}/reject', [UserController::class, 'rejectRiderApplication']);

        // Admin Shares (5% Platform Fee)
        Route::get('/admin/shares', [AdminShareController::class, 'index']);
        Route::put('/admin/shares/{id}/mark-paid', [AdminShareController::class, 'markPaid']);
        Route::post('/admin/shares/sync', [AdminShareController::class, 'sync']);

        // System Settings
        Route::get('/admin/settings', [SettingController::class, 'index']);
        Route::put('/admin/settings', [SettingController::class, 'update']);
        Route::post('/admin/settings/reset', [SettingController::class, 'reset']);
    });
});
