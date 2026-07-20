import 'dart:convert';
import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/utils/api_service.dart';

/// Booking tracking: full detail + status timeline + cancel (while allowed).
class CarWashBookingDetailsScreen extends StatefulWidget {
  const CarWashBookingDetailsScreen({super.key});

  @override
  State<CarWashBookingDetailsScreen> createState() =>
      _CarWashBookingDetailsScreenState();
}

class _CarWashBookingDetailsScreenState
    extends State<CarWashBookingDetailsScreen> {
  Map<String, dynamic>? _booking;
  bool _isLoading = true;
  bool _cancelling = false;
  String _errorMessage = '';
  int? _bookingId;

  static const _statusFlow = [
    'pending',
    'confirmed',
    'worker_assigned',
    'washing',
    'ready',
    'completed',
  ];

  static const _statusLabels = {
    'pending': 'Pending',
    'confirmed': 'Confirmed',
    'worker_assigned': 'Worker Assigned',
    'washing': 'Washing',
    'ready': 'Ready',
    'completed': 'Completed',
    'cancelled': 'Cancelled',
  };

  static const _statusDescriptions = {
    'pending': 'Waiting for the vendor to confirm your booking.',
    'confirmed': 'Your booking is confirmed.',
    'worker_assigned': 'A worker has been assigned to your vehicle.',
    'washing': 'Your vehicle is being washed.',
    'ready': 'Your vehicle is ready for pickup.',
    'completed': 'Service completed. Thank you!',
    'cancelled': 'This booking was cancelled.',
  };

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_bookingId == null) {
      final args =
          ModalRoute.of(context)?.settings.arguments as Map<String, dynamic>?;
      _bookingId = args?['bookingId'] is int
          ? args!['bookingId'] as int
          : int.tryParse('${args?['bookingId']}');
      _fetchBooking();
    }
  }

  double _asDouble(dynamic v) =>
      v is num ? v.toDouble() : double.tryParse('$v') ?? 0;

  Future<void> _fetchBooking() async {
    if (_bookingId == null) {
      setState(() {
        _isLoading = false;
        _errorMessage = 'Booking not found.';
      });
      return;
    }
    try {
      final response =
          await ApiService.get('/customer/car-wash/bookings/$_bookingId');
      final body = jsonDecode(response.body);
      if (!mounted) return;
      if (response.statusCode == 200 && body['success'] == true) {
        setState(() {
          _booking = Map<String, dynamic>.from(body['data']);
          _isLoading = false;
          _errorMessage = '';
        });
      } else {
        setState(() {
          _errorMessage =
              body['message']?.toString() ?? 'Booking not found.';
          _isLoading = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _errorMessage = ApiService.connectionErrorMessage;
          _isLoading = false;
        });
      }
    }
  }

  Future<void> _cancelBooking() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape:
            RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: const Text('Cancel booking?'),
        content: const Text(
            'This will cancel your car wash booking. This cannot be undone.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep booking'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Cancel booking',
                style: TextStyle(color: Color(0xFFEF4444))),
          ),
        ],
      ),
    );
    if (confirmed != true || _cancelling) return;

    setState(() => _cancelling = true);
    try {
      final response = await ApiService.patch(
          '/customer/car-wash/bookings/$_bookingId/cancel', {});
      final body = jsonDecode(response.body);
      if (!mounted) return;
      if (response.statusCode == 200 && body['success'] == true) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
              content: Text('Booking cancelled.'),
              backgroundColor: Color(0xFF10B981)),
        );
        _fetchBooking();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text(
                  body['message']?.toString() ?? 'Could not cancel.'),
              backgroundColor: AppColors.error),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text(ApiService.connectionErrorMessage),
              backgroundColor: AppColors.error),
        );
      }
    } finally {
      if (mounted) setState(() => _cancelling = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = (_booking?['status'] ?? '').toString();
    final cancellable = ['pending', 'confirmed'].contains(status);

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back, color: Color(0xFF0F172A)),
          onPressed: () => Navigator.pop(context),
        ),
        title: const Text('Booking Details',
            style: TextStyle(
                color: Color(0xFF0F172A),
                fontSize: 18,
                fontWeight: FontWeight.bold)),
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _errorMessage.isNotEmpty
              ? _buildError()
              : RefreshIndicator(
                  onRefresh: _fetchBooking,
                  color: AppColors.primary,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(16),
                    children: [
                      _buildStatusHeader(status),
                      const SizedBox(height: 14),
                      if (status != 'cancelled') ...[
                        _buildTimeline(status),
                        const SizedBox(height: 14),
                      ],
                      _buildDetailsCard(),
                      const SizedBox(height: 14),
                      _buildPriceCard(),
                      if (cancellable) ...[
                        const SizedBox(height: 20),
                        SizedBox(
                          height: 48,
                          child: OutlinedButton(
                            onPressed: _cancelling ? null : _cancelBooking,
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppColors.error,
                              side:
                                  const BorderSide(color: Color(0xFFEF4444)),
                              shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14)),
                            ),
                            child: _cancelling
                                ? const SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(
                                        strokeWidth: 2))
                                : const Text('Cancel Booking',
                                    style: TextStyle(
                                        fontWeight: FontWeight.bold)),
                          ),
                        ),
                      ],
                      const SizedBox(height: 30),
                    ],
                  ),
                ),
    );
  }

  Widget _buildError() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.error_outline,
                size: 52, color: Color(0xFF94A3B8)),
            const SizedBox(height: 12),
            Text(_errorMessage,
                textAlign: TextAlign.center,
                style:
                    const TextStyle(color: Color(0xFF64748B), fontSize: 14)),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () {
                setState(() => _isLoading = true);
                _fetchBooking();
              },
              style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white),
              child: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStatusHeader(String status) {
    final isCancelled = status == 'cancelled';
    final isDone = status == 'completed';
    final color = isCancelled
        ? AppColors.error
        : isDone
            ? AppColors.success
            : AppColors.primary;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: color,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Icon(
              isCancelled
                  ? Icons.close
                  : isDone
                      ? Icons.check
                      : Icons.local_car_wash,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _statusLabels[status] ?? status,
                  style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: color),
                ),
                const SizedBox(height: 2),
                Text(
                  _statusDescriptions[status] ?? '',
                  style: const TextStyle(
                      fontSize: 12, color: Color(0xFF64748B)),
                ),
                const SizedBox(height: 4),
                Text(
                  _booking?['booking_code']?.toString() ?? '',
                  style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF94A3B8)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTimeline(String status) {
    final currentIndex = _statusFlow.indexOf(status);
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: List.generate(_statusFlow.length, (i) {
          final reached = i <= currentIndex;
          final isLast = i == _statusFlow.length - 1;
          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Column(
                children: [
                  Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      color:
                          reached ? AppColors.success : AppColors.surface,
                      shape: BoxShape.circle,
                      border: Border.all(
                          color: reached
                              ? AppColors.success
                              : AppColors.border,
                          width: 2),
                    ),
                    child: reached
                        ? const Icon(Icons.check,
                            size: 13, color: Colors.white)
                        : null,
                  ),
                  if (!isLast)
                    Container(
                      width: 2,
                      height: 26,
                      color: i < currentIndex
                          ? AppColors.success
                          : AppColors.border,
                    ),
                ],
              ),
              const SizedBox(width: 12),
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(
                  _statusLabels[_statusFlow[i]] ?? '',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight:
                        reached ? FontWeight.bold : FontWeight.normal,
                    color: reached
                        ? const Color(0xFF0F172A)
                        : const Color(0xFF94A3B8),
                  ),
                ),
              ),
            ],
          );
        }),
      ),
    );
  }

  Widget _buildDetailsCard() {
    final b = _booking!;
    final rows = <(IconData, String, String)>[
      (Icons.storefront_outlined, 'Vendor', '${b['vendor_name'] ?? ''}'),
      (Icons.local_car_wash_outlined, 'Service', '${b['service_name'] ?? ''}'),
      if ((b['worker_name'] ?? '').toString().isNotEmpty)
        (Icons.person_outline, 'Worker', '${b['worker_name']}'),
      (
        Icons.directions_car_outlined,
        'Vehicle',
        '${b['vehicle_type_name'] ?? ''} — ${b['vehicle_plate'] ?? ''}'
      ),
      (
        Icons.calendar_today_outlined,
        'Date & time',
        '${(b['scheduled_date'] ?? '').toString().split('T').first} at ${b['scheduled_time'] ?? ''}'
      ),
      (
        Icons.payments_outlined,
        'Payment',
        (b['payment_status'] ?? 'unpaid').toString().toUpperCase()
      ),
    ];
    final addons = List<Map<String, dynamic>>.from(b['addons'] ?? []);

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ...rows.map((r) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  children: [
                    Icon(r.$1, size: 17, color: const Color(0xFF64748B)),
                    const SizedBox(width: 10),
                    SizedBox(
                      width: 90,
                      child: Text(r.$2,
                          style: const TextStyle(
                              fontSize: 12, color: Color(0xFF94A3B8))),
                    ),
                    Expanded(
                      child: Text(r.$3,
                          style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF0F172A))),
                    ),
                  ],
                ),
              )),
          if (addons.isNotEmpty) ...[
            const Divider(height: 16),
            const Text('ADD-ONS',
                style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.bold,
                    color: Color(0xFF94A3B8),
                    letterSpacing: 1)),
            const SizedBox(height: 6),
            ...addons.map((a) => Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${a['name']}',
                          style: const TextStyle(fontSize: 13)),
                      Text(
                          '+\$${_asDouble(a['price']).toStringAsFixed(2)}',
                          style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF16A34A))),
                    ],
                  ),
                )),
          ],
        ],
      ),
    );
  }

  Widget _buildPriceCard() {
    final b = _booking!;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          _price('Service', _asDouble(b['base_price'])),
          if (_asDouble(b['vehicle_price']) != 0)
            _price('Vehicle adjustment', _asDouble(b['vehicle_price'])),
          if (_asDouble(b['addons_price']) > 0)
            _price('Add-ons', _asDouble(b['addons_price'])),
          if (_asDouble(b['discount']) > 0)
            _price('Discount', -_asDouble(b['discount'])),
          const Divider(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('Total',
                  style:
                      TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
              Text('\$${_asDouble(b['total_price']).toStringAsFixed(2)}',
                  style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF16A34A))),
            ],
          ),
        ],
      ),
    );
  }

  Widget _price(String label, double value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style:
                  const TextStyle(fontSize: 13, color: Color(0xFF64748B))),
          Text('\$${value.toStringAsFixed(2)}',
              style: const TextStyle(
                  fontSize: 13, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}
