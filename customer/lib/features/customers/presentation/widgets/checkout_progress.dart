import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';

/// The stages the backend reports for an async checkout, in the order the
/// customer experiences them. Mirrors `CheckoutService.STAGES`.
enum CheckoutStage {
  sending,
  awaitingApproval,
  verifying,
  creatingOrder,
  completed,
  failed,
  cancelled,
  timedOut,
}

CheckoutStage checkoutStageFrom(String? raw) {
  switch (raw) {
    case 'sending':
      return CheckoutStage.sending;
    case 'awaiting_approval':
      return CheckoutStage.awaitingApproval;
    case 'verifying':
      return CheckoutStage.verifying;
    case 'creating_order':
      return CheckoutStage.creatingOrder;
    case 'completed':
      return CheckoutStage.completed;
    case 'cancelled':
      return CheckoutStage.cancelled;
    case 'timed_out':
      return CheckoutStage.timedOut;
    default:
      return CheckoutStage.failed;
  }
}

class _Step {
  final CheckoutStage stage;
  final String label;
  final String hint;
  const _Step(this.stage, this.label, this.hint);
}

const List<_Step> _steps = <_Step>[
  _Step(CheckoutStage.sending, 'Sending payment request', 'Contacting your mobile wallet…'),
  _Step(CheckoutStage.awaitingApproval, 'Waiting for your approval',
      'Check your phone and tap Approve / OK.'),
  _Step(CheckoutStage.verifying, 'Verifying payment', 'Confirming with the provider…'),
  _Step(CheckoutStage.creatingOrder, 'Creating your order', 'Almost there…'),
  _Step(CheckoutStage.completed, 'Order completed', 'Taking you to your receipt…'),
];

/// Replaces the indefinite spinner with a live checklist, so the customer can
/// always see exactly where their payment is.
class CheckoutProgressView extends StatelessWidget {
  final CheckoutStage stage;
  final String? failReason;
  final bool canRetry;
  final VoidCallback? onRetry;
  final VoidCallback? onCheckStatus;
  final VoidCallback? onCancel;

  const CheckoutProgressView({
    super.key,
    required this.stage,
    this.failReason,
    this.canRetry = false,
    this.onRetry,
    this.onCheckStatus,
    this.onCancel,
  });

  int get _activeIndex {
    final i = _steps.indexWhere((s) => s.stage == stage);
    if (i != -1) return i;
    return _steps.length - 1; // a terminal failure sits at the last attempted step
  }

  bool get _isFailure =>
      stage == CheckoutStage.failed ||
      stage == CheckoutStage.cancelled ||
      stage == CheckoutStage.timedOut;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F172A);
    final textSecondary = isDark ? Colors.white70 : const Color(0xFF64748B);
    final active = _activeIndex;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              _isFailure ? _failureTitle() : 'Processing your order',
              textAlign: TextAlign.center,
              style: TextStyle(color: textPrimary, fontSize: 22, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Text(
              _isFailure
                  ? (failReason ?? 'Something went wrong with your payment.')
                  : 'This only takes a moment. Keep this screen open.',
              textAlign: TextAlign.center,
              style: TextStyle(color: textSecondary, fontSize: 14, height: 1.4),
            ),
            const SizedBox(height: 32),

            ..._steps.asMap().entries.map((entry) {
              final i = entry.key;
              final step = entry.value;
              final done = !_isFailure && i < active || stage == CheckoutStage.completed && i <= active;
              final current = !_isFailure && i == active && stage != CheckoutStage.completed;
              final failedHere = _isFailure && i == active;
              return _row(step, done, current, failedHere, textPrimary, textSecondary);
            }),

            if (_isFailure) ...[
              const SizedBox(height: 28),
              if (canRetry && onRetry != null)
                ElevatedButton(
                  onPressed: onRetry,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  child: const Text('Try again', style: TextStyle(fontWeight: FontWeight.bold)),
                ),
              if (onCheckStatus != null) ...[
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: onCheckStatus,
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  child: const Text('Check payment status'),
                ),
              ],
              if (onCancel != null) ...[
                const SizedBox(height: 6),
                TextButton(onPressed: onCancel, child: const Text('Back to payment')),
              ],
            ],
          ],
        ),
      ),
    );
  }

  String _failureTitle() {
    switch (stage) {
      case CheckoutStage.cancelled:
        return 'Payment cancelled';
      case CheckoutStage.timedOut:
        return 'No confirmation received';
      default:
        return 'Payment failed';
    }
  }

  Widget _row(_Step step, bool done, bool current, bool failedHere, Color primary, Color secondary) {
    late final Widget leading;
    if (failedHere) {
      leading = const Icon(Icons.error, color: Color(0xFFDC2626), size: 24);
    } else if (done) {
      leading = const Icon(Icons.check_circle, color: Color(0xFF16A34A), size: 24);
    } else if (current) {
      leading = const SizedBox(
        width: 22, height: 22,
        child: CircularProgressIndicator(
          strokeWidth: 2.5,
          valueColor: AlwaysStoppedAnimation<Color>(AppColors.primary),
        ),
      );
    } else {
      leading = Icon(Icons.circle_outlined, color: secondary.withAlpha(90), size: 22);
    }

    final emphasised = current || failedHere;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 26, child: Center(child: leading)),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  step.label,
                  style: TextStyle(
                    color: done || emphasised ? primary : secondary,
                    fontSize: 15,
                    fontWeight: emphasised ? FontWeight.bold : FontWeight.w600,
                  ),
                ),
                if (current)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(step.hint,
                        style: TextStyle(color: secondary, fontSize: 12.5, height: 1.3)),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
