import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Star, MessageSquare } from 'lucide-react';
import api from '../../lib/axios';
import QuantitySelector from '../../components/customer/QuantitySelector';
import SellerLocationMap from '../../components/customer/SellerLocationMap';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import type { CartItem, Product, ProductSize } from '../../types/marketplace';
import {
  SIZE_LABELS,
  formatPrice,
  formatUnitSuffix,
  priceForSize,
  priceRange,
  resolveProductImage,
} from '../../types/marketplace';

type ProductReviewItem = {
  id: number;
  product_id: number;
  user_id: number;
  user_name: string;
  rating: number;
  comment: string | null;
  created_at: string | null;
};

const SIZES: ProductSize[] = ['small', 'medium', 'large', 'jumbo'];

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { user } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [size, setSize] = useState<ProductSize>('medium');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  // Reviews & Ratings state
  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [reviewsCount, setReviewsCount] = useState<number>(0);
  const [reviewsLoading, setReviewsLoading] = useState<boolean>(true);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);

  useEffect(() => {
    const fetchProduct = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/products/${id}`);
        setProduct(res.data.product);
      } catch {
        setProduct(null);
      } finally {
        setLoading(false);
      }
    };

    const fetchReviews = async () => {
      setReviewsLoading(true);
      try {
        const res = await api.get(`/products/${id}/reviews`);
        setReviews(res.data.reviews ?? []);
        setAverageRating(Number(res.data.average_rating ?? 0));
        setReviewsCount(Number(res.data.reviews_count ?? 0));
      } catch {
        setReviews([]);
        setAverageRating(0);
        setReviewsCount(0);
      } finally {
        setReviewsLoading(false);
      }
    };

    if (id) {
      fetchProduct();
      fetchReviews();
    }
  }, [id]);

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setReviewError(null);
    setReviewSuccess(null);

    if (reviewRating < 1 || reviewRating > 5) {
      setReviewError('Please select a star rating from 1 to 5.');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await api.post(`/products/${id}/reviews`, {
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      });
      if (res.data.review) {
        setReviews((prev) => [res.data.review, ...prev]);
      }
      setAverageRating(Number(res.data.average_rating ?? averageRating));
      setReviewsCount(Number(res.data.reviews_count ?? reviewsCount + 1));
      setReviewComment('');
      setReviewRating(5);
      setReviewSuccess('Thank you! Your review has been posted.');
    } catch (err: any) {
      const errData = err?.response?.data;
      if (errData?.errors) {
        setReviewError(Object.values(errData.errors).flat().join(', '));
      } else {
        setReviewError(errData?.message ?? 'Failed to submit review. Please try again.');
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const getStockForSize = (s: ProductSize): number => {
    if (!product) return 0;
    switch (s) {
      case 'small':
        return product.stock_small ?? 0;
      case 'medium':
        return product.stock_medium ?? 0;
      case 'large':
        return product.stock_large ?? 0;
      case 'jumbo':
        return product.stock_jumbo ?? 0;
      default:
        return 0;
    }
  };

  const availableSizes = product ? SIZES.filter((s) => getStockForSize(s) > 0) : [];

  // Automatically select first available size when product loads
  useEffect(() => {
    if (product && availableSizes.length > 0) {
      setSize(availableSizes[0]);
      if (product.unit_type === 'per_kilo') {
        setQuantity(1.0);
      }
    }
  }, [product]);

  // Adjust quantity if size stock changes
  useEffect(() => {
    setQuantity(product?.unit_type === 'per_kilo' ? 1.0 : 1);
  }, [size, product?.unit_type]);

  const handleAddToCart = () => {
    if (!product) return;
    addItem({
      productId: product.id,
      name: product.name,
      image: product.image ?? null,
      farmId: product.farm_id,
      farmName: product.farm?.name ?? 'Local Farm',
      farmLocation: product.farm?.location ?? 'Roxas City, Capiz',
      category: product.category,
      unitType: product.unit_type,
      incrementStep: Number(product.increment_step || (product.unit_type === 'per_kilo' ? 0.5 : 1)),
      size,
      unitPrice: priceForSize(product, size),
      quantity,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  const handleBuyNow = () => {
    if (!product) return;
    const buyNowItem: CartItem = {
      productId: product.id,
      name: product.name,
      image: product.image ?? null,
      farmId: product.farm_id,
      farmName: product.farm?.name ?? 'Local Farm',
      farmLocation: product.farm?.location ?? 'Roxas City, Capiz',
      category: product.category,
      unitType: product.unit_type,
      incrementStep: Number(product.increment_step || (product.unit_type === 'per_kilo' ? 0.5 : 1)),
      size,
      unitPrice: priceForSize(product, size),
      quantity,
    };

    sessionStorage.setItem(
      'poultrylink_checkout',
      JSON.stringify({
        items: [buyNowItem],
        isBuyNow: true,
        fromCart: false,
      }),
    );

    navigate('/customer/checkout', {
      state: {
        checkoutItems: [buyNowItem],
        isBuyNow: true,
        fromCart: false,
      },
    });
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-3xl bg-white/60" />;
  }

  if (!product) {
    return (
      <div className="rounded-2xl bg-white p-12 text-center shadow-card">
        <p className="text-gray-500">Product not found.</p>
        <Link to="/customer" className="mt-4 inline-block text-brand hover:underline">
          Back to marketplace
        </Link>
      </div>
    );
  }

  const currentPrice = priceForSize(product, size);
  const farmName = product.farm?.name ?? 'Local Farm';
  const isVerified = product.farm?.permit_status === 'approved';
  const isExpired = product.farm?.is_permit_expired;

  return (
    <div className="space-y-6">
      <Link
        to="/customer"
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-brand"
      >
        ← Back to marketplace
      </Link>

      <div className="grid gap-8 rounded-3xl bg-white p-6 shadow-card lg:grid-cols-2 lg:p-8">
        {/* Image */}
        <div className="overflow-hidden rounded-2xl bg-gray-100 relative">
          <img
            src={resolveProductImage(product.image, product.category)}
            alt={product.name}
            onError={(e) => {
              e.currentTarget.src = resolveProductImage(null, product.category);
            }}
            className="aspect-square w-full object-cover"
          />
          <span className="absolute left-4 top-4 rounded-full bg-slate-950/70 backdrop-blur-md px-3.5 py-1 text-xs font-semibold text-white capitalize">
            {product.category === 'dressed_chicken' ? 'Dressed Chicken' : product.category}
          </span>
        </div>

        {/* Details */}
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand">{product.category === 'dressed_chicken' ? 'Dressed Chicken' : product.category}</p>
            <h1 className="mt-1 text-3xl font-bold text-gray-900">{product.name}</h1>
            
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-500">
              <Link
                to={`/customer/shops/${product.farm_id}`}
                className="flex items-center gap-1.5 font-semibold text-slate-700 hover:text-brand transition hover:underline"
              >
                {farmName}
                {isVerified && (
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-100 ml-1">
                    Verified Farm
                  </span>
                )}
                {isExpired && (
                  <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 border border-rose-100 ml-1">
                    Permit Expired
                  </span>
                )}
              </Link>
            </div>
          </div>

          <div>
            <p className="text-sm text-gray-500">Price</p>
            <p className="text-2xl font-bold text-brand">
              {priceRange(product)}
              <span className="text-base font-normal text-gray-500 ml-1">{formatUnitSuffix(product.unit_type)}</span>
            </p>
            {product.category === 'eggs' && availableSizes.length > 0 && (
              <p className="mt-1 text-lg font-semibold text-gray-800">
                Selected: {formatPrice(currentPrice)} <span className="text-sm font-normal text-gray-500">{formatUnitSuffix(product.unit_type)}</span>
              </p>
            )}
            {product.unit_type === 'per_kilo' && (
              <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-block font-medium">
                ⚖️ Estimated Price – Final amount will be updated once weighed by the seller
              </p>
            )}
          </div>

          {/* Size options - Only for Eggs */}
          {product.category === 'eggs' && (
            <div>
              <p className="mb-3 text-sm font-semibold text-gray-700">Size</p>
              {availableSizes.length === 0 ? (
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 text-sm font-semibold text-red-700">
                  Out of Stock in all sizes.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableSizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSize(s)}
                      className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                        size === s
                          ? 'border-brand bg-brand text-white'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-brand/50'
                      }`}
                    >
                      {SIZE_LABELS[s]}
                      <span className="ml-1.5 text-xs opacity-80">
                        ({formatPrice(priceForSize(product, s))})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quantity */}
          {(product.category !== 'eggs' ? (product.stock > 0 || availableSizes.length > 0) : availableSizes.length > 0) && (
            <div>
              <p className="mb-3 text-sm font-semibold text-gray-700">Quantity</p>
              <QuantitySelector
                value={quantity}
                onChange={setQuantity}
                max={product.category !== 'eggs' ? (product.stock || getStockForSize(size)) : getStockForSize(size)}
                unitType={product.unit_type}
                step={product.increment_step ? Number(product.increment_step) : (product.unit_type === 'per_kilo' ? 0.1 : 1)}
              />
              <p className="mt-2 text-xs text-gray-400">
                {product.category !== 'eggs' ? (product.stock || getStockForSize(size)) : getStockForSize(size)} in stock
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={availableSizes.length === 0 || quantity > getStockForSize(size)}
              onClick={handleAddToCart}
              className="flex-1 rounded-xl bg-[#D96B27] hover:bg-[#C55A1A] active:bg-[#B34F14] py-3 px-5 text-sm font-semibold text-white shadow-sm transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {added ? 'Added to Cart' : 'Add to Cart'}
            </button>
            <button
              type="button"
              disabled={availableSizes.length === 0 || quantity > getStockForSize(size)}
              onClick={handleBuyNow}
              className="flex-1 rounded-full border-2 border-brand px-6 py-3 font-bold text-brand transition hover:bg-brand/5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Buy Now
            </button>
          </div>

          {/* Description */}
          <div className="border-t border-gray-100 pt-5 space-y-3">
            <div>
              <h3 className="font-semibold text-gray-900">Description</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">
                {product.description ?? 'No description available.'}
              </p>
            </div>
            
            <div className="text-sm bg-slate-50 rounded-2xl p-4 space-y-1">
              <p className="text-gray-600">
                <strong>Farm Origin / Source:</strong>{' '}
                <span className="text-slate-900 font-semibold">{product.farm_origin || farmName}</span>
              </p>
              <p className="text-gray-500 text-xs">
                <strong>Shop Address:</strong> {product.farm?.full_address || product.farm?.location || 'Roxas City, Capiz'}
              </p>
            </div>
          </div>

          {/* Reviews & Ratings */}
          <div className="border-t border-gray-100 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-brand" />
                <h3 className="font-semibold text-gray-900">Reviews &amp; Ratings</h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-4 w-4 ${
                        star <= Math.round(averageRating)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-gray-300'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-bold text-gray-900">
                  {reviewsCount > 0 ? averageRating.toFixed(1) : '0.0'}
                </span>
                <span className="text-xs text-gray-500">
                  ({reviewsCount} {reviewsCount === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            </div>

            {/* Submit Review Form (Logged-in Customers) */}
            {user && user.role === 'customer' && (
              <form
                onSubmit={handleReviewSubmit}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-gray-800">Rate this product</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= (hoverRating || reviewRating);
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
                          aria-label={`Rate ${star} out of 5 stars`}
                        >
                          <Star
                            className={`h-6 w-6 transition-colors ${
                              active ? 'fill-amber-400 text-amber-400' : 'text-gray-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                    <span className="ml-1.5 text-xs font-semibold text-gray-600">
                      {reviewRating} / 5
                    </span>
                  </div>
                </div>

                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Share your feedback about freshness, quality, or packaging (optional)..."
                  className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
                />

                {reviewError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    {reviewError}
                  </p>
                )}
                {reviewSuccess && (
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                    {reviewSuccess}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="rounded-xl bg-[#D96B27] hover:bg-[#C55A1A] active:bg-[#B34F14] px-4 py-2 text-xs font-semibold text-white shadow-sm transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              </form>
            )}

            {/* Existing Customer Feedback */}
            <div className="space-y-3">
              {reviewsLoading ? (
                <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
              ) : reviews.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-gray-500">
                  No customer reviews yet. Be the first to rate this product!
                </p>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-gray-900">{rev.user_name}</span>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3.5 w-3.5 ${
                                star <= rev.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-gray-200'
                              }`}
                            />
                          ))}
                        </div>
                        {rev.created_at && (
                          <span className="text-[11px] text-gray-400">
                            {new Date(rev.created_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="text-sm text-gray-600 leading-relaxed">{rev.comment}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Seller Location & Map */}
      {product.farm && (
        <SellerLocationMap
          name={farmName}
          latitude={product.farm.latitude}
          longitude={product.farm.longitude}
          fullAddress={product.farm.full_address}
          location={product.farm.location}
          cardTitle="Seller & Store Location"
        />
      )}
    </div>
  );
}
