import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/constants/app_spacing.dart';
import '../../../../core/routes/app_routes.dart';
import '../../../../core/theme/theme_provider.dart';
import '../../../../core/utils/api_service.dart';

class CarWashServiceScreen extends StatefulWidget {
  const CarWashServiceScreen({super.key});

  @override
  State<CarWashServiceScreen> createState() => _CarWashServiceScreenState();
}

class _CarWashServiceScreenState extends State<CarWashServiceScreen> {
  List<dynamic> _vendors = [];
  List<dynamic> _filteredVendors = [];
  bool _isLoading = true;
  String _errorMessage = '';
  String _searchQuery = '';

  double _asDouble(dynamic value, {double fallback = 0.0}) {
    if (value == null) return fallback;
    if (value is num) return value.toDouble();
    return double.tryParse(value.toString()) ?? fallback;
  }

  int _asInt(dynamic value, {int fallback = 0}) {
    if (value == null) return fallback;
    if (value is int) return value;
    if (value is num) return value.toInt();
    return int.tryParse(value.toString()) ?? fallback;
  }

  @override
  void initState() {
    super.initState();
    _fetchData();
  }

  Future<void> _fetchData() async {
    setState(() {
      _isLoading = true;
      _errorMessage = '';
    });

    try {
      final response = await ApiService.get('/customer/car-wash/vendors-products?product=Car Wash');
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        final List<dynamic> data = json is Map && json['data'] is List
            ? List<dynamic>.from(json['data'])
            : const [];
        setState(() {
          _vendors = data;
          _filteredVendors = data;
        });
      } else {
        setState(() {
          _errorMessage = 'Server error (${response.statusCode})';
        });
      }
    } catch (e) {
      setState(() {
        _errorMessage = 'Failed to load car wash services';
      });
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _filterVendors(String query) {
    final q = query.toLowerCase();
    setState(() {
      _searchQuery = query;
      if (q.isEmpty) {
        _filteredVendors = List<dynamic>.from(_vendors);
      } else {
        _filteredVendors = _vendors.where((vendor) {
          final vendorName = (vendor['vendor_name'] ?? '').toString().toLowerCase();
          final location = (vendor['location'] ?? '').toString().toLowerCase();
          final products = (vendor['products'] as List<dynamic>? ?? []);
          final productMatch = products.any((product) {
            final name = (product['product_name'] ?? '').toString().toLowerCase();
            final category = (product['category'] ?? '').toString().toLowerCase();
            final description = (product['description'] ?? '').toString().toLowerCase();
            return name.contains(q) || category.contains(q) || description.contains(q);
          });
          return vendorName.contains(q) || location.contains(q) || productMatch;
        }).toList();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    Provider.of<ThemeProvider>(context);
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final bgColor = theme.scaffoldBackgroundColor;
    final textSecondary = cs.onSurface.withOpacity(0.7);

    return Scaffold(
      backgroundColor: bgColor,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(AppSpacing.m),
              child: Row(
                children: [
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: Icon(Icons.arrow_back, color: cs.onSurface),
                  ),
                  const SizedBox(width: 8),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Car Wash Services',
                        style: TextStyle(
                          color: cs.onSurface,
                          fontSize: 20,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Text(
                        'Choose a vendor and package to book your wash',
                        style: TextStyle(color: textSecondary, fontSize: 12),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.m),
              child: Container(
                height: 52,
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.m),
                decoration: BoxDecoration(
                  color: theme.colorScheme.surface.withOpacity(0.6),
                  borderRadius: BorderRadius.circular(AppSpacing.radiusL),
                  border: Border.all(color: cs.outline.withOpacity(0.2)),
                ),
                child: Row(
                  children: [
                    Icon(Icons.search, color: textSecondary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        style: TextStyle(color: cs.onSurface),
                        onChanged: _filterVendors,
                        decoration: InputDecoration(
                          hintText: 'Search vendor or package...',
                          hintStyle: TextStyle(color: textSecondary),
                          border: InputBorder.none,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.m),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _fetchData,
                child: _isLoading
                    ? const Center(child: CircularProgressIndicator())
                    : _errorMessage.isNotEmpty
                        ? Center(
                            child: Padding(
                              padding: const EdgeInsets.all(24.0),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(Icons.local_car_wash, size: 56, color: AppColors.primary),
                                  const SizedBox(height: 12),
                                  Text(_errorMessage, textAlign: TextAlign.center),
                                  const SizedBox(height: 12),
                                  ElevatedButton(
                                    onPressed: _fetchData,
                                    child: const Text('Retry'),
                                  ),
                                ],
                              ),
                            ),
                          )
                        : _filteredVendors.isEmpty
                            ? Center(
                                child: Text(
                                  _searchQuery.isEmpty
                                      ? 'No car wash services available'
                                      : 'No services found for "$_searchQuery"',
                                  style: TextStyle(color: textSecondary),
                                ),
                              )
                            : ListView.builder(
                                padding: const EdgeInsets.all(AppSpacing.m),
                                itemCount: _filteredVendors.length,
                                itemBuilder: (context, index) {
                                  final vendor = _filteredVendors[index];
                                  final products = (vendor['products'] as List<dynamic>? ?? []);
                                  return _vendorSection(context, vendor, products);
                                },
                              ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _vendorSection(BuildContext context, dynamic vendor, List<dynamic> products) {
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final vendorName = (vendor['vendor_name'] ?? 'Vendor').toString();
    final vendorInitial = vendorName.isNotEmpty ? vendorName.substring(0, 1).toUpperCase() : 'V';

    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 18,
                backgroundColor: AppColors.primary.withOpacity(0.12),
                child: Text(
                  vendorInitial,
                  style: const TextStyle(
                    color: AppColors.primary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      vendorName,
                      style: TextStyle(
                        color: cs.onSurface,
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                      ),
                    ),
                    Text(
                      vendor['location'] ?? 'Mogadishu',
                      style: TextStyle(color: cs.onSurface.withOpacity(0.65), fontSize: 12),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: cs.surface,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: cs.outline.withOpacity(0.15)),
                ),
                child: Text(
                  '${products.length} packages',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppColors.primary),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 220,
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              itemCount: products.length,
              itemBuilder: (context, index) {
                return _serviceCard(context, vendor, products[index]);
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _serviceCard(BuildContext context, dynamic vendor, dynamic product) {
    final theme = Theme.of(context);
    final cs = theme.colorScheme;
    final name = product['product_name']?.toString() ?? 'Car Wash Package';
    final price = _asDouble(product['selling_price'] ?? product['price']);
    final stock = _asInt(product['stock'] ?? product['stock_quantity']);
    final unit = product['unit']?.toString() ?? 'Session';
    final imageUrl = product['image_url']?.toString() ?? '';

    return GestureDetector(
      onTap: () {
        Navigator.pushNamed(
          context,
          AppRoutes.productDetails,
          arguments: {
            'product_id': product['product_id'],
            'product_name': name,
            'price': price,
            'stock': stock,
            'unit': unit,
            'category': product['category'] ?? 'Car Wash',
            'description': product['description'] ?? 'Professional car wash service.',
            'image_url': imageUrl,
            'vendor_id': vendor['vendor_id'] ?? vendor['id'],
            'vendor_name': vendor['vendor_name']?.toString(),
            'vendor_logo': vendor['logo'] ?? vendor['logo_url'],
          },
        );
      },
      child: Container(
        width: 220,
        margin: const EdgeInsets.only(right: 12),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: cs.surface.withOpacity(0.7),
          borderRadius: BorderRadius.circular(AppSpacing.radiusXL),
          border: Border.all(color: cs.outline.withOpacity(0.15)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Container(
                width: double.infinity,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(AppSpacing.radiusL),
                  color: AppColors.primary.withOpacity(0.08),
                ),
                clipBehavior: Clip.antiAlias,
                child: imageUrl.isNotEmpty
                    ? Image.network(
                        imageUrl.startsWith('http')
                            ? imageUrl
                            : '${ApiService.baseUrl.replaceAll('/api', '')}$imageUrl',
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const Center(
                          child: Icon(Icons.local_car_wash, size: 42, color: AppColors.primary),
                        ),
                      )
                    : const Center(
                        child: Icon(Icons.local_car_wash, size: 42, color: AppColors.primary),
                      ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              name,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: cs.onSurface, fontSize: 14, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 4),
            Text(
              '\$${price.toStringAsFixed(2)} / $unit',
              style: const TextStyle(
                color: AppColors.primary,
                fontSize: 14,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Available: $stock',
              style: TextStyle(color: cs.onSurface.withOpacity(0.6), fontSize: 11),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () {
                  Navigator.pushNamed(
                    context,
                    AppRoutes.productDetails,
                    arguments: {
                      'product_id': product['product_id'],
                      'product_name': name,
                      'price': price,
                      'stock': stock,
                      'unit': unit,
                      'category': product['category'] ?? 'Car Wash',
                      'description': product['description'] ?? 'Professional car wash service.',
                      'image_url': imageUrl,
                      'vendor_id': vendor['vendor_id'] ?? vendor['id'],
                      'vendor_name': vendor['vendor_name']?.toString(),
                      'vendor_logo': vendor['logo'] ?? vendor['logo_url'],
                    },
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                child: const Text('Book Service', style: TextStyle(fontWeight: FontWeight.bold)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
