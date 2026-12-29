package pt.hortaviva.app;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.NonNull;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private static final String TAG = "HortaVivaPlayBilling";
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private BillingClient billingClient;
    private PluginCall pendingPurchaseCall;
    private String pendingProductId;

    @Override
    public void load() {
        super.load();
        ensureBillingClient();
    }

    @Override
    protected void handleOnDestroy() {
        if (billingClient != null) {
            try {
                billingClient.endConnection();
            } catch (Exception ignored) {}
            billingClient = null;
        }
        super.handleOnDestroy();
    }

    private BillingClient ensureBillingClient() {
        if (billingClient == null) {
            PendingPurchasesParams pendingParams = PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts()
                .build();
            billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(pendingParams)
                .build();
        }
        return billingClient;
    }

    private void withConnection(PluginCall call, Runnable onReady) {
        BillingClient client = ensureBillingClient();
        if (client.isReady()) {
            onReady.run();
            return;
        }
        final AtomicBoolean finished = new AtomicBoolean(false);
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                if (!finished.compareAndSet(false, true)) return;
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    onReady.run();
                } else {
                    String msg = billingResult.getDebugMessage();
                    if (msg == null || msg.isEmpty()) {
                        msg = "Google Play Billing indisponível (código " + billingResult.getResponseCode() + ").";
                    }
                    call.reject(msg, String.valueOf(billingResult.getResponseCode()));
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                Log.w(TAG, "Ligação ao Google Play Billing interrompida.");
            }
        });
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        withConnection(call, () -> {
            BillingResult result = ensureBillingClient().isFeatureSupported(BillingClient.FeatureType.SUBSCRIPTIONS);
            JSObject ret = new JSObject();
            ret.put("supported", result.getResponseCode() == BillingClient.BillingResponseCode.OK);
            ret.put("responseCode", result.getResponseCode());
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getSubscriptions(PluginCall call) {
        JSArray idsArray = call.getArray("productIds");
        if (idsArray == null || idsArray.length() == 0) {
            call.reject("productIds em falta.");
            return;
        }

        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        try {
            for (int i = 0; i < idsArray.length(); i++) {
                String id = idsArray.getString(i);
                if (id != null && !id.trim().isEmpty()) {
                    products.add(
                        QueryProductDetailsParams.Product.newBuilder()
                            .setProductId(id.trim())
                            .setProductType(BillingClient.ProductType.SUBS)
                            .build()
                    );
                }
            }
        } catch (Exception e) {
            call.reject("Lista productIds inválida: " + e.getMessage());
            return;
        }

        if (products.isEmpty()) {
            call.reject("Nenhum productId válido fornecido.");
            return;
        }

        withConnection(call, () -> {
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(products)
                .build();

            ensureBillingClient().queryProductDetailsAsync(params, (billingResult, productDetailsResult) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject(
                        billingResult.getDebugMessage() != null && !billingResult.getDebugMessage().isEmpty()
                            ? billingResult.getDebugMessage()
                            : "Erro ao consultar subscrições (" + billingResult.getResponseCode() + ").",
                        String.valueOf(billingResult.getResponseCode())
                    );
                    return;
                }

                JSArray list = new JSArray();
                List<ProductDetails> detailsList = productDetailsResult.getProductDetailsList();
                if (detailsList != null) {
                    for (ProductDetails details : detailsList) {
                        JSObject item = new JSObject();
                        item.put("productId", details.getProductId());
                        item.put("title", details.getName());
                        item.put("description", details.getDescription());

                        List<ProductDetails.SubscriptionOfferDetails> offers = details.getSubscriptionOfferDetails();
                        if (offers != null && !offers.isEmpty()) {
                            ProductDetails.SubscriptionOfferDetails offer = offers.get(0);
                            item.put("basePlanId", offer.getBasePlanId());
                            item.put("offerToken", offer.getOfferToken());
                            List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
                            if (phases != null && !phases.isEmpty()) {
                                ProductDetails.PricingPhase phase = phases.get(phases.size() - 1);
                                item.put("priceString", phase.getFormattedPrice());
                                item.put("priceMicros", phase.getPriceAmountMicros());
                                item.put("currencyCode", phase.getPriceCurrencyCode());
                            }
                        }
                        list.put(item);
                    }
                }

                JSObject ret = new JSObject();
                ret.put("products", list);
                call.resolve(ret);
            });
        });
    }

    @PluginMethod
    public void purchaseSubscription(PluginCall call) {
        String productId = call.getString("productId");
        String basePlanId = call.getString("basePlanId");

        if (productId == null || productId.trim().isEmpty()) {
            call.reject("productId em falta.");
            return;
        }
        if (pendingPurchaseCall != null) {
            call.reject("Já existe uma compra em curso.");
            return;
        }

        final String targetId = productId.trim();

        withConnection(call, () -> {
            List<QueryProductDetailsParams.Product> products = new ArrayList<>();
            products.add(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(targetId)
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build()
            );
            QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(products)
                .build();

            ensureBillingClient().queryProductDetailsAsync(params, (billingResult, productDetailsResult) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject(
                        billingResult.getDebugMessage() != null && !billingResult.getDebugMessage().isEmpty()
                            ? billingResult.getDebugMessage()
                            : "Erro ao obter produto (" + billingResult.getResponseCode() + ").",
                        String.valueOf(billingResult.getResponseCode())
                    );
                    return;
                }

                List<ProductDetails> detailsList = productDetailsResult.getProductDetailsList();
                if (detailsList == null || detailsList.isEmpty()) {
                    call.reject(
                        "Subscrição '" + targetId + "' ainda não encontrada na Google Play. Verifica se já foi criada e ativada na Play Console.",
                        "PRODUCT_NOT_FOUND"
                    );
                    return;
                }

                ProductDetails productDetails = detailsList.get(0);
                List<ProductDetails.SubscriptionOfferDetails> offers = productDetails.getSubscriptionOfferDetails();
                if (offers == null || offers.isEmpty()) {
                    call.reject("Nenhum plano base ativo para '" + targetId + "'.", "NO_OFFER");
                    return;
                }

                ProductDetails.SubscriptionOfferDetails selectedOffer = null;
                if (basePlanId != null && !basePlanId.trim().isEmpty()) {
                    for (ProductDetails.SubscriptionOfferDetails offer : offers) {
                        if (basePlanId.trim().equals(offer.getBasePlanId())) {
                            selectedOffer = offer;
                            break;
                        }
                    }
                }
                if (selectedOffer == null) {
                    selectedOffer = offers.get(0);
                }

                BillingFlowParams.ProductDetailsParams productParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(productDetails)
                    .setOfferToken(selectedOffer.getOfferToken())
                    .build();

                List<BillingFlowParams.ProductDetailsParams> paramsList = new ArrayList<>();
                paramsList.add(productParams);

                BillingFlowParams flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(paramsList)
                    .build();

                Activity activity = getActivity();
                if (activity == null) {
                    call.reject("Atividade Android indisponível.");
                    return;
                }

                pendingPurchaseCall = call;
                pendingProductId = targetId;

                mainHandler.post(() -> {
                    BillingResult launchResult = ensureBillingClient().launchBillingFlow(activity, flowParams);
                    if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        PluginCall failedCall = pendingPurchaseCall;
                        pendingPurchaseCall = null;
                        pendingProductId = null;
                        if (failedCall != null) {
                            failedCall.reject(
                                launchResult.getDebugMessage() != null && !launchResult.getDebugMessage().isEmpty()
                                    ? launchResult.getDebugMessage()
                                    : "Não foi possível abrir o pagamento Google Play.",
                                String.valueOf(launchResult.getResponseCode())
                            );
                        }
                    }
                });
            });
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, List<Purchase> purchases) {
        PluginCall call = pendingPurchaseCall;
        String fallbackProductId = pendingProductId;
        pendingPurchaseCall = null;
        pendingProductId = null;

        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null && !purchases.isEmpty()) {
            Purchase targetPurchase = purchases.get(0);
            for (Purchase p : purchases) {
                if (fallbackProductId != null && p.getProducts().contains(fallbackProductId)) {
                    targetPurchase = p;
                    break;
                }
            }

            if (targetPurchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                acknowledgeIfNeeded(targetPurchase);
                if (call != null) {
                    call.resolve(purchaseToJSObject(targetPurchase));
                }
                return;
            } else if (targetPurchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                if (call != null) {
                    call.reject("Pagamento pendente de confirmação na Google Play.", "PENDING");
                }
                return;
            }
        }

        if (call != null) {
            if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
                call.reject("Compra cancelada pelo utilizador.", "USER_CANCELED");
            } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                call.reject("Já tens esta subscrição ativa. Usa 'Restaurar Compras'.", "ITEM_ALREADY_OWNED");
            } else {
                String msg = billingResult.getDebugMessage();
                if (msg == null || msg.isEmpty()) {
                    msg = "Pagamento não concluído (código " + code + ").";
                }
                call.reject(msg, String.valueOf(code));
            }
        }
    }

    @PluginMethod
    public void getActiveSubscriptions(PluginCall call) {
        withConnection(call, () -> {
            QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.SUBS)
                .build();

            ensureBillingClient().queryPurchasesAsync(params, (billingResult, purchases) -> {
                if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject(
                        billingResult.getDebugMessage() != null && !billingResult.getDebugMessage().isEmpty()
                            ? billingResult.getDebugMessage()
                            : "Erro ao verificar compras (" + billingResult.getResponseCode() + ").",
                        String.valueOf(billingResult.getResponseCode())
                    );
                    return;
                }

                JSArray list = new JSArray();
                if (purchases != null) {
                    for (Purchase p : purchases) {
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            acknowledgeIfNeeded(p);
                            list.put(purchaseToJSObject(p));
                        }
                    }
                }

                JSObject ret = new JSObject();
                ret.put("purchases", list);
                call.resolve(ret);
            });
        });
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (purchase.isAcknowledged()) return;
        AcknowledgePurchaseParams ackParams = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.getPurchaseToken())
            .build();
        ensureBillingClient().acknowledgePurchase(ackParams, result -> {
            Log.i(TAG, "Acknowledge compra: code=" + result.getResponseCode() + " msg=" + result.getDebugMessage());
        });
    }

    private JSObject purchaseToJSObject(Purchase purchase) {
        JSObject obj = new JSObject();
        JSArray productIds = new JSArray();
        for (String id : purchase.getProducts()) {
            productIds.put(id);
        }
        obj.put("productIds", productIds);
        obj.put("orderId", purchase.getOrderId());
        obj.put("purchaseToken", purchase.getPurchaseToken());
        obj.put("purchaseTime", purchase.getPurchaseTime());
        obj.put("acknowledged", purchase.isAcknowledged());
        obj.put("autoRenewing", purchase.isAutoRenewing());
        return obj;
    }
}
