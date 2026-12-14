<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductReview;
use App\Services\ActivityLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ProductReviewController extends Controller
{
    /**
     * List all reviews for a product along with its average rating.
     */
    public function index(int $id)
    {
        $product = Product::findOrFail($id);

        $reviews = ProductReview::where('product_id', $product->id)
            ->with('user:id,fullname,username')
            ->latest()
            ->get()
            ->map(function (ProductReview $review) {
                return [
                    'id' => $review->id,
                    'product_id' => $review->product_id,
                    'user_id' => $review->user_id,
                    'user_name' => $review->user?->fullname ?: ($review->user?->username ?: 'Customer'),
                    'rating' => (int) $review->rating,
                    'comment' => $review->comment,
                    'created_at' => $review->created_at ? $review->created_at->toIso8601String() : null,
                ];
            });

        $reviewsCount = $reviews->count();
        $averageRating = $reviewsCount > 0 ? round($reviews->avg('rating'), 1) : 0;

        return response()->json([
            'reviews' => $reviews,
            'average_rating' => $averageRating,
            'reviews_count' => $reviewsCount,
        ]);
    }

    /**
     * Store a new product review from an authenticated customer.
     */
    public function store(Request $request, int $id)
    {
        $product = Product::findOrFail($id);
        $user = $request->user();

        $validator = Validator::make($request->all(), [
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $data = $validator->validated();

        $review = ProductReview::create([
            'product_id' => $product->id,
            'user_id' => $user->id,
            'rating' => (int) $data['rating'],
            'comment' => isset($data['comment']) && trim($data['comment']) !== '' ? trim($data['comment']) : null,
        ]);

        // Recalculate and sync the product's average rating
        $averageRating = round((float) ProductReview::where('product_id', $product->id)->avg('rating'), 1);
        $reviewsCount = ProductReview::where('product_id', $product->id)->count();

        $product->rating = $averageRating;
        $product->save();

        ActivityLogService::log("Customer rated product {$product->name} ({$review->rating}/5)", $user->id);

        return response()->json([
            'message' => 'Review submitted successfully.',
            'review' => [
                'id' => $review->id,
                'product_id' => $review->product_id,
                'user_id' => $review->user_id,
                'user_name' => $user->fullname ?: ($user->username ?: 'Customer'),
                'rating' => (int) $review->rating,
                'comment' => $review->comment,
                'created_at' => $review->created_at ? $review->created_at->toIso8601String() : null,
            ],
            'average_rating' => $averageRating,
            'reviews_count' => $reviewsCount,
        ], 201);
    }
}
